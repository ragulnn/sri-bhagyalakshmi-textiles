import crypto from 'crypto';
import express, { Express, Request } from 'express';
import type { AuditLog } from './audit.js';
import { noopAudit } from './audit.js';
import { clientInfo, asyncRoute } from './security.js';
import { PgLimiter, sharedRateLimit, type Limiter } from './sharedLimiter.js';
import type { Db } from './db.js';

/**
 * Inbound webhooks (payment gateway, courier, etc.).
 *
 * A request is accepted only if ALL of these hold, checked in this order:
 *   1. The signature is a valid HMAC-SHA256 of the exact raw body (and timestamp, if the sender
 *      provides one), compared in constant time.
 *   2. The timestamp, when present, is within the tolerance window. This stops an old capture being
 *      replayed later.
 *   3. The event id has not been seen before. This stops a capture being replayed inside the window,
 *      and is the only replay defence for senders that do not sign a timestamp.
 * Steps 2 and 3 run only after step 1, so an unauthenticated caller can never write to the replay store.
 */

export interface WebhookScheme {
  name: string;
  signatureHeader: string;
  eventIdHeader: string;
  /** When set, the signed payload is `${timestamp}.${rawBody}` and the window is enforced. */
  timestampHeader?: string;
  toleranceSec: number;
  encoding: 'hex' | 'base64';
}

export const SCHEMES: Record<string, WebhookScheme> = {
  /** Our own format: X-Signature = HMAC(secret, `${X-Timestamp}.${body}`). Use this for anything custom. */
  generic: { name: 'generic', signatureHeader: 'x-signature', timestampHeader: 'x-timestamp', eventIdHeader: 'x-event-id', toleranceSec: 300, encoding: 'hex' },
  /** Razorpay: HMAC(secret, body) in X-Razorpay-Signature. No signed timestamp, so event-id replay protection does the work. */
  razorpay: { name: 'razorpay', signatureHeader: 'x-razorpay-signature', eventIdHeader: 'x-razorpay-event-id', toleranceSec: 300, encoding: 'hex' }
};

export type Reason = 'missing_signature' | 'bad_signature' | 'missing_timestamp' | 'stale_timestamp' | 'missing_event_id' | 'replay';
export type VerifyOutcome = { ok: true; eventId: string } | { ok: false; reason: Reason };

type Headers = Record<string, string | string[] | undefined>;
const one = (h: Headers, name: string): string => {
  const v = h[name];
  return (Array.isArray(v) ? v[0] : v || '').toString().trim();
};

export function sign(scheme: WebhookScheme, secret: string, rawBody: Buffer | string, timestamp?: string | number): string {
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody);
  const h = crypto.createHmac('sha256', secret);
  if (scheme.timestampHeader) h.update(`${timestamp}.`);
  return h.update(body).digest(scheme.encoding);
}

/** Pure check of steps 1 and 2 plus event-id presence. Step 3 is the ReplayGuard's job. */
export function verifySignature(scheme: WebhookScheme, secret: string, rawBody: Buffer, headers: Headers, now = Date.now()): VerifyOutcome {
  const given = one(headers, scheme.signatureHeader).replace(/^sha256=/i, '');
  if (!given) return { ok: false, reason: 'missing_signature' };

  let ts = '';
  if (scheme.timestampHeader) {
    ts = one(headers, scheme.timestampHeader);
    if (!/^\d{9,13}$/.test(ts)) return { ok: false, reason: 'missing_timestamp' };
  }

  const expected = sign(scheme, secret, rawBody, ts);
  const a = Buffer.from(given, scheme.encoding);
  const b = Buffer.from(expected, scheme.encoding);
  // Length check first: timingSafeEqual throws on unequal lengths, and length is not secret.
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'bad_signature' };

  if (scheme.timestampHeader) {
    const ms = ts.length > 11 ? Number(ts) : Number(ts) * 1000; // accept seconds or milliseconds
    if (Math.abs(now - ms) > scheme.toleranceSec * 1000) return { ok: false, reason: 'stale_timestamp' };
  }

  const eventId = one(headers, scheme.eventIdHeader);
  if (!/^[A-Za-z0-9_.:-]{6,128}$/.test(eventId)) return { ok: false, reason: 'missing_event_id' };
  return { ok: true, eventId };
}

/**
 * Remembers event ids so each is processed once. Stored in PostgreSQL, so a restart does not reopen the
 * replay window and two replicas cannot both accept the same event: `INSERT ... ON CONFLICT DO NOTHING`
 * lets exactly one caller win. Entries are kept for `ttlMs` (default 7 days, longer than senders retry).
 */
export class ReplayGuard {
  private claims = 0;
  constructor(private db: Db, private ttlMs = 7 * 24 * 60 * 60 * 1000) {}

  /** Returns true when the id is NEW (and records it), false when it is a replay. */
  async claim(eventId: string): Promise<boolean> {
    const r = await this.db.q(
      { role: 'system' },
      `INSERT INTO webhook_events (event_id, expires_at) VALUES ($1, now() + make_interval(secs => $2)) ON CONFLICT (event_id) DO NOTHING RETURNING 1`,
      [eventId, this.ttlMs / 1000]
    );
    if (++this.claims % 100 === 0) this.db.q({ role: 'system' }, 'DELETE FROM webhook_events WHERE expires_at < now()').catch(() => {});
    return r.length === 1;
  }

  /** Lets a failed delivery be retried by the sender if processing itself failed. */
  async release(eventId: string): Promise<void> {
    await this.db.q({ role: 'system' }, 'DELETE FROM webhook_events WHERE event_id = $1', [eventId]);
  }
}

export interface WebhookOptions {
  secret: string;
  scheme?: WebhookScheme;
  audit?: AuditLog;
  db: Db;
  limiter?: Limiter;
  /** Business logic goes here, e.g. mark an order paid. It only runs for verified, first-time events. */
  onEvent?: (event: { id: string; body: any; raw: Buffer }) => void | Promise<void>;
}

/**
 * Mounts POST /api/webhooks/inbound. MUST be called before the global JSON body parser: signatures are
 * computed over the exact bytes received, and re-serialised JSON would not match.
 */
export function setupWebhooks(app: Express, opts: WebhookOptions) {
  if (!opts.secret || opts.secret.length < 16) {
    throw new Error('WEBHOOK_SECRET must be at least 16 characters.');
  }
  const scheme = opts.scheme || SCHEMES.generic;
  const audit = opts.audit || noopAudit;
  const limiter = opts.limiter || new PgLimiter(opts.db);
  const replay = new ReplayGuard(opts.db);

  app.post(
    '/api/webhooks/inbound',
    sharedRateLimit(limiter, { name: 'webhook', max: 120, windowMs: 60_000 }),
    express.raw({ type: () => true, limit: '256kb' }),
    asyncRoute(async (req: Request, res) => {
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const { ip, ua } = clientInfo(req);
      const verdict = verifySignature(scheme, opts.secret, raw, req.headers);

      if ('reason' in verdict) {
        audit.record({ kind: 'security', action: 'webhook.rejected', outcome: 'denied', ip, ua, details: { reason: verdict.reason, scheme: scheme.name, bytes: raw.length } });
        // Same status for every failure reason: do not tell an attacker which check they failed.
        return res.status(401).json({ error: 'Invalid webhook.' });
      }

      if (!(await replay.claim(verdict.eventId))) {
        audit.record({ kind: 'security', action: 'webhook.replay_blocked', outcome: 'denied', ip, ua, target: verdict.eventId });
        // 2xx so a legitimate sender's retry of an event we already handled stops retrying.
        return res.status(200).json({ ok: true, duplicate: true });
      }

      let body: any = null;
      try {
        body = JSON.parse(raw.toString('utf8'));
      } catch {
        /* non-JSON payloads are allowed through to onEvent as raw */
      }
      try {
        await opts.onEvent?.({ id: verdict.eventId, body, raw });
      } catch (error) {
        await replay.release(verdict.eventId);
        console.error('Webhook handler failed:', error);
        audit.record({ kind: 'webhook', action: 'webhook.failed', outcome: 'failure', ip, target: verdict.eventId });
        return res.status(500).json({ error: 'Could not process the webhook.' });
      }
      audit.record({ kind: 'webhook', action: 'webhook.accepted', outcome: 'success', ip, target: verdict.eventId, details: { scheme: scheme.name, event: typeof body?.event === 'string' ? body.event.slice(0, 80) : undefined, bytes: raw.length } });
      res.status(200).json({ ok: true });
    })
  );

  return { replay };
}
