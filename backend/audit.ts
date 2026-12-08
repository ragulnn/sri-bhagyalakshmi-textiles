import crypto from 'crypto';
import type { Db } from './db.js';
import type { Request } from 'express';
import { clientInfo, identityOf } from './security.js';

/**
 * Tamper-evident audit log.
 *
 *  - Stored in the `audit_log` table, which is append-only: the app role has no UPDATE/DELETE/TRUNCATE
 *    privilege (database/hardening.sql), and triggers block them even for the table owner.
 *  - Every entry carries the hash of the one before it ("chain"). Editing, deleting or re-ordering any
 *    entry breaks every hash after it, and `verify()` reports exactly where. This still holds if someone
 *    gets past the database permissions.
 *  - Set AUDIT_HMAC_KEY to make the hashes keyed (HMAC-SHA256), so a database administrator cannot
 *    recompute a consistent chain without the key either.
 *  - Writers on any number of replicas are serialised with an advisory lock, so the chain stays linear.
 *  - Every entry is also written to stdout as `AUDIT {json}` so your log platform (Log Analytics, etc.)
 *    holds a copy outside the database. That copy is what covers the newest entries, which no chain can:
 *    truncating the tail leaves a valid chain.
 */

export type AuditKind = 'admin' | 'customer' | 'security' | 'webhook' | 'system';
export type Outcome = 'success' | 'failure' | 'denied';

export interface AuditEvent {
  kind: AuditKind;
  action: string;
  outcome?: Outcome;
  actor?: { role: string; id?: string };
  ip?: string;
  ua?: string;
  target?: string;
  details?: Record<string, unknown>;
}

export interface VerifyResult {
  ok: boolean;
  entries: number;
  /** 1-based line number of the first problem */
  line?: number;
  error?: string;
}

export interface AuditLog {
  record(event: AuditEvent): void;
  /** Convenience: pulls actor, IP and user agent from the request. */
  fromReq(req: Request, event: Omit<AuditEvent, 'actor' | 'ip' | 'ua'>): void;
  verify(): Promise<VerifyResult>;
  /** Resolves once everything recorded so far has been written. */
  flush(): Promise<void>;
}

const GENESIS = '0'.repeat(64);
const MAX_DETAIL_CHARS = 4000;
const MAX_QUEUE = 5000;
const LOCK_KEY = 727_002;

function mac(key: string | undefined, payload: string): string {
  return key
    ? crypto.createHmac('sha256', key).update(payload).digest('hex')
    : crypto.createHash('sha256').update(payload).digest('hex');
}

/** Keeps one entry from ballooning the log (a catalogue diff, a hostile user agent, etc.). */
function bounded(details: Record<string, unknown> | undefined) {
  if (!details) return undefined;
  const text = JSON.stringify(details);
  if (text.length <= MAX_DETAIL_CHARS) return details;
  return { truncated: true, preview: text.slice(0, MAX_DETAIL_CHARS) };
}

/* ------------------------------------------------------------------- storage */

export interface AuditRow {
  seq: number;
  hash: string;
  line: string;
}
export interface AuditSink {
  /** Atomically appends rows. `build` is called once per row, in order, with the tail it must chain to. */
  append(count: number, build: (tail: { seq: number; hash: string }, i: number) => AuditRow): Promise<void>;
  /** All rows in order. */
  read(): AsyncIterable<AuditRow>;
}

/** PostgreSQL sink: one transaction per batch, serialised across replicas by an advisory lock. */
export function pgAuditSink(db: Db): AuditSink {
  return {
    async append(count, build) {
      await db.tx({ role: 'system' }, async (c) => {
        await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
        const last = await c.query('SELECT seq, hash FROM audit_log ORDER BY seq DESC LIMIT 1');
        let tail = last.rows[0] ? { seq: Number(last.rows[0].seq), hash: last.rows[0].hash as string } : { seq: 0, hash: GENESIS };
        for (let i = 0; i < count; i++) {
          const row = build(tail, i);
          await c.query('INSERT INTO audit_log (seq, hash, line) VALUES ($1, $2, $3)', [row.seq, row.hash, row.line]);
          tail = { seq: row.seq, hash: row.hash };
        }
      });
    },
    async *read() {
      let after = 0;
      for (;;) {
        const rows = await db.q({ role: 'system' }, 'SELECT seq, hash, line FROM audit_log WHERE seq > $1 ORDER BY seq LIMIT 1000', [after]);
        if (!rows.length) return;
        for (const r of rows) yield { seq: Number(r.seq), hash: r.hash, line: r.line };
        after = Number(rows[rows.length - 1].seq);
      }
    }
  };
}

/** In-memory sink for tests. */
export function memoryAuditSink(): AuditSink & { rows: AuditRow[] } {
  const rows: AuditRow[] = [];
  return {
    rows,
    async append(count, build) {
      for (let i = 0; i < count; i++) {
        const t = rows.length ? { seq: rows[rows.length - 1].seq, hash: rows[rows.length - 1].hash } : { seq: 0, hash: GENESIS };
        rows.push(build(t, i));
      }
    },
    async *read() {
      for (const r of rows) yield r;
    }
  };
}

export function createAuditLog(
  sink: AuditSink,
  opts: { hmacKey?: string; stdout?: boolean; maxSecurityPerMinute?: number } = {}
): AuditLog {
  const key = opts.hmacKey || undefined;
  const echo = opts.stdout !== false;
  const maxSecurity = opts.maxSecurityPerMinute ?? 30;

  const queue: AuditEvent[] = [];
  let pumping: Promise<void> | null = null;

  // Flood control for security events only. An attack must not be able to fill the database or bury the
  // log, but admin actions and webhooks are never dropped.
  const burst = new Map<string, { n: number; since: number; dropped: number }>();

  async function pump() {
    while (queue.length) {
      const batch = queue.splice(0, 50);
      const lines: string[] = [];
      try {
        await sink.append(batch.length, (tail, i) => {
          const ev = batch[i];
          const entry = {
            seq: tail.seq + 1,
            ts: new Date().toISOString(),
            prev: tail.hash,
            kind: ev.kind,
            action: ev.action,
            outcome: ev.outcome ?? 'success',
            actor: ev.actor,
            ip: ev.ip,
            ua: ev.ua,
            target: ev.target,
            details: bounded(ev.details)
          };
          const hash = mac(key, JSON.stringify(entry));
          const line = JSON.stringify({ ...entry, hash });
          lines.push(line);
          return { seq: entry.seq, hash, line };
        });
        if (echo) for (const l of lines) console.log('AUDIT ' + l);
      } catch (error) {
        // A failing audit store must be loud, but must not take the shop down with it. The event is still
        // emitted to stdout so the platform's log copy has it.
        console.error('AUDIT WRITE FAILED:', error);
        for (const ev of batch) console.log('AUDIT_UNPERSISTED ' + JSON.stringify({ ts: new Date().toISOString(), ...ev }));
      }
    }
  }

  function kick() {
    if (pumping === null) pumping = pump().finally(() => { pumping = null; if (queue.length) kick(); });
  }

  function enqueue(ev: AuditEvent) {
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push(ev);
    kick();
  }

  function record(ev: AuditEvent) {
    if (ev.kind === 'security') {
      const k = `${ev.action}|${ev.ip || ''}`;
      const now = Date.now();
      const b = burst.get(k) || { n: 0, since: now, dropped: 0 };
      if (now - b.since >= 60_000) {
        if (b.dropped > 0) {
          enqueue({ kind: 'security', action: 'events_suppressed', outcome: 'denied', ip: ev.ip, details: { action: ev.action, dropped: b.dropped } });
        }
        b.n = 0;
        b.since = now;
        b.dropped = 0;
      }
      if (b.n >= maxSecurity) {
        b.dropped++;
        burst.set(k, b);
        return;
      }
      b.n++;
      burst.set(k, b);
      if (burst.size > 5000) burst.clear();
    }
    enqueue(ev);
  }

  async function verify(): Promise<VerifyResult> {
    let prev = GENESIS;
    let expectedSeq = 1;
    let n = 0;
    for await (const row of sink.read()) {
      let obj: any;
      try {
        obj = JSON.parse(row.line);
      } catch {
        return { ok: false, entries: n, line: row.seq, error: 'Entry is not valid JSON.' };
      }
      const { hash, ...entry } = obj;
      if (row.seq !== expectedSeq || entry.seq !== expectedSeq) return { ok: false, entries: n, line: row.seq, error: `Expected entry ${expectedSeq} but found ${row.seq}. An entry was removed or reordered.` };
      if (entry.prev !== prev) return { ok: false, entries: n, line: row.seq, error: 'Chain broken: this entry does not follow the previous one.' };
      if (hash !== row.hash || hash !== mac(key, JSON.stringify(entry))) return { ok: false, entries: n, line: row.seq, error: 'Entry was modified after it was written (or AUDIT_HMAC_KEY differs).' };
      prev = hash;
      expectedSeq++;
      n++;
    }
    return { ok: true, entries: n };
  }

  async function flush() {
    while (pumping !== null || queue.length > 0) {
      if (pumping === null) kick();
      await pumping;
    }
  }

  return {
    record,
    verify,
    flush,
    fromReq(req, ev) {
      const who = identityOf(req);
      const { ip, ua } = clientInfo(req);
      record({ ...ev, actor: who ? { role: who.role, id: who.id } : { role: 'anonymous' }, ip, ua });
    }
  };
}

/** A log that discards everything. Used when a module is mounted without one. */
export const noopAudit: AuditLog = {
  record() {},
  fromReq() {},
  verify: async () => ({ ok: true, entries: 0 }),
  flush: async () => {}
};

/* ------------------------------------------------------------------- diffs */

type AnyObj = Record<string, any>;
const TRACKED_SAREE_FIELDS = ['name', 'price', 'originalPrice', 'stockQuantity', 'inStock', 'categoryId', 'sku'] as const;
const MAX_CHANGES = 60;

export interface CatalogueDiff {
  summary: {
    sareesAdded: number;
    sareesRemoved: number;
    sareesChanged: number;
    categoriesAdded: number;
    categoriesRemoved: number;
    categoriesRenamed: number;
  };
  changes: Record<string, unknown>[];
  /** True when nothing of interest changed (e.g. a re-save). */
  empty: boolean;
}

/** Who-changed-what for products, prices and stock: old and new values for every tracked field. */
export function diffCatalogue(before: { categories?: AnyObj[]; sarees?: AnyObj[] } | null, after: { categories: AnyObj[]; sarees: AnyObj[] }): CatalogueDiff {
  const oldSarees = new Map((before?.sarees || []).map((s) => [s.id, s]));
  const newSarees = new Map(after.sarees.map((s) => [s.id, s]));
  const oldCats = new Map((before?.categories || []).map((c) => [c.id, c]));
  const newCats = new Map(after.categories.map((c) => [c.id, c]));
  const changes: Record<string, unknown>[] = [];
  const summary = { sareesAdded: 0, sareesRemoved: 0, sareesChanged: 0, categoriesAdded: 0, categoriesRemoved: 0, categoriesRenamed: 0 };
  const push = (c: Record<string, unknown>) => {
    if (changes.length < MAX_CHANGES) changes.push(c);
  };

  for (const [id, s] of newSarees) {
    const o = oldSarees.get(id);
    if (!o) {
      summary.sareesAdded++;
      push({ change: 'product_added', sku: s.sku, name: s.name, price: s.price, stockQuantity: s.stockQuantity });
      continue;
    }
    const delta: Record<string, { from: unknown; to: unknown }> = {};
    for (const f of TRACKED_SAREE_FIELDS) {
      if (JSON.stringify(o[f]) !== JSON.stringify(s[f])) delta[f] = { from: o[f], to: s[f] };
    }
    if (Object.keys(delta).length) {
      summary.sareesChanged++;
      push({ change: 'product_changed', sku: s.sku, fields: delta });
    }
  }
  for (const [id, o] of oldSarees) {
    if (!newSarees.has(id)) {
      summary.sareesRemoved++;
      push({ change: 'product_removed', sku: o.sku, name: o.name, price: o.price });
    }
  }
  for (const [id, c] of newCats) {
    const o = oldCats.get(id);
    if (!o) {
      summary.categoriesAdded++;
      push({ change: 'category_added', name: c.name });
    } else if (o.name !== c.name) {
      summary.categoriesRenamed++;
      push({ change: 'category_renamed', from: o.name, to: c.name });
    }
  }
  for (const [id, o] of oldCats) {
    if (!newCats.has(id)) {
      summary.categoriesRemoved++;
      push({ change: 'category_removed', name: o.name });
    }
  }
  return { summary, changes, empty: Object.values(summary).every((n) => n === 0) };
}

function flatten(v: any, prefix: string, out: Record<string, string>) {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const k of Object.keys(v)) flatten(v[k], prefix ? `${prefix}.${k}` : k, out);
  } else {
    out[prefix] = JSON.stringify(v);
  }
}

const clip = (s: string) => (s.length > 90 ? s.slice(0, 90) + '…' : s);

/**
 * Which site settings changed, with old and new values. Coupon codes are reduced to a count:
 * codes behave like passwords for discounts, and the log is read by more people than the portal is.
 */
export function diffSettings(before: AnyObj | null, after: AnyObj): { changed: Record<string, { from: string; to: string }>; empty: boolean } {
  const a: Record<string, string> = {};
  const b: Record<string, string> = {};
  flatten(before || {}, '', a);
  flatten(after, '', b);
  const changed: Record<string, { from: string; to: string }> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[k] === b[k]) continue;
    if (k === 'commerce.coupons') {
      const n = (s?: string) => (s ? (JSON.parse(s) as unknown[]).length : 0);
      changed[k] = { from: `${n(a[k])} coupon(s)`, to: `${n(b[k])} coupon(s)` };
    } else {
      changed[k] = { from: clip(a[k] ?? 'unset'), to: clip(b[k] ?? 'unset') };
    }
  }
  return { changed, empty: Object.keys(changed).length === 0 };
}

/** 98765-43210 becomes ******3210. Enough to recognise a customer, not enough to contact one. */
export const maskPhone = (p: unknown) => (typeof p === 'string' && p.length >= 4 ? '*'.repeat(Math.max(0, p.length - 4)) + p.slice(-4) : '****');
