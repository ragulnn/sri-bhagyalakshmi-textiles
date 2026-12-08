import crypto from 'crypto';
import { stripTrailing } from './textUtil.js';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * Shared security building blocks. Deliberately dependency-free: every piece here is small enough to
 * read in one sitting, and not adding packages keeps the supply-chain surface unchanged.
 */

/* ------------------------------------------------------------------ identity */

export type Role = 'admin' | 'customer';
export interface Identity {
  role: Role;
  /** admin: short session id (never the token); customer: user id */
  id: string;
}

/** Set by requireAdmin / requireUser. Anything that reads this must be behind one of those guards. */
export const identityOf = (req: Request): Identity | undefined => (req as any).identity;

export const clientInfo = (req: Request) => ({
  ip: req.ip || 'unknown',
  ua: String(req.headers['user-agent'] || '').slice(0, 200)
});

/** Backend-enforced role check. Never reads anything the browser can set other than the bearer token. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, res, next) => {
    const who = identityOf(req);
    if (!who || !roles.includes(who.role)) return res.status(403).json({ error: 'Not allowed.' });
    next();
  };

/** Extracts the token from `Authorization: Bearer <token>`; anything malformed yields ''. */
export function bearerToken(req: Request): string {
  const m = /^Bearer\s+(\S{16,200})$/i.exec(String(req.headers.authorization || ''));
  return m ? m[1] : '';
}

export const sha256hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/* ---------------------------------------------------------------- rate limit */

/**
 * Sliding-window limiter held in memory. One instance per process: fine for the single-replica
 * deployment this app uses. If you scale to several replicas, move the counters to a shared store.
 */
export class RateLimiter {
  private hits = new Map<string, { t: number[]; windowMs: number }>();
  private timer: NodeJS.Timeout;

  constructor(private maxKeys = 50_000) {
    this.timer = setInterval(() => this.sweep(), 5 * 60 * 1000);
    this.timer.unref();
  }

  private live(key: string, windowMs: number): number[] {
    const now = Date.now();
    const rec = this.hits.get(key);
    if (!rec) return [];
    rec.t = rec.t.filter((x) => now - x < windowMs);
    return rec.t;
  }

  /** True when `key` has already used up `max` hits inside the window. Does not count a hit. */
  isLimited(key: string, max: number, windowMs: number): boolean {
    return this.live(key, windowMs).length >= max;
  }

  /** Seconds until the oldest hit leaves the window (for Retry-After). */
  retryAfter(key: string, windowMs: number): number {
    const t = this.live(key, windowMs);
    if (!t.length) return 1;
    return Math.max(1, Math.ceil((t[0] + windowMs - Date.now()) / 1000));
  }

  hit(key: string, windowMs: number): void {
    if (!this.hits.has(key) && this.hits.size >= this.maxKeys) {
      // Memory guard: an attacker rotating keys must not be able to grow this without bound.
      let drop = Math.ceil(this.maxKeys / 10);
      for (const k of this.hits.keys()) {
        this.hits.delete(k);
        if (--drop <= 0) break;
      }
    }
    const rec = this.hits.get(key) || { t: [], windowMs };
    rec.windowMs = Math.max(rec.windowMs, windowMs);
    rec.t.push(Date.now());
    this.hits.set(key, rec);
  }

  /** Count-and-check in one step. Returns true when the request must be refused. */
  consume(key: string, max: number, windowMs: number): boolean {
    if (this.isLimited(key, max, windowMs)) return true;
    this.hit(key, windowMs);
    return false;
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private sweep() {
    const now = Date.now();
    for (const [k, rec] of this.hits) {
      if (!rec.t.length || now - rec.t[rec.t.length - 1] >= rec.windowMs) this.hits.delete(k);
    }
  }

  stop() {
    clearInterval(this.timer);
  }
}

/** Express middleware that applies a per-IP (or custom key) limit and answers 429 with Retry-After. */
export function rateLimit(
  limiter: RateLimiter,
  opts: {
    name: string;
    max: number;
    windowMs: number;
    key?: (req: Request) => string;
    onLimit?: (req: Request) => void;
  }
): RequestHandler {
  return (req, res, next) => {
    const key = `${opts.name}:${opts.key ? opts.key(req) : req.ip || 'unknown'}`;
    if (limiter.consume(key, opts.max, opts.windowMs)) {
      res.setHeader('Retry-After', String(limiter.retryAfter(key, opts.windowMs)));
      opts.onLimit?.(req);
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }
    next();
  };
}

/* ------------------------------------------------------------------- headers */

/**
 * Headers for everything the Node process serves. It only ever returns JSON and images, so the CSP is
 * as strict as CSP gets: nothing may load, run or embed from these responses.
 * (The HTML page and its own, looser CSP are served by Nginx. See frontend/default.conf.template.)
 */
export function securityHeaders(): RequestHandler {
  return (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    // Personal data must never sit in a shared cache. Routes that want caching (images) override this.
    if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
    next();
  };
}

export function requestId(): RequestHandler {
  return (req, res, next) => {
    const id = crypto.randomUUID();
    (req as any).id = id;
    res.setHeader('X-Request-Id', id);
    next();
  };
}

/**
 * With FORCE_HTTPS=true, plain-HTTP requests are redirected (GET/HEAD) or refused (everything else).
 * "Plain HTTP" is judged from X-Forwarded-Proto, which only means something when TRUST_PROXY is set
 * to match your proxy chain. /healthz stays reachable over HTTP for probes.
 */
export function httpsOnly(enabled: boolean): RequestHandler {
  return (req, res, next) => {
    if (!enabled || req.secure || req.path === '/healthz') return next();
    const host = String(req.headers.host || '');
    if ((req.method === 'GET' || req.method === 'HEAD') && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) {
      return res.redirect(308, `https://${host}${req.originalUrl}`);
    }
    return res.status(400).json({ error: 'HTTPS is required.' });
  };
}

/* --------------------------------------------------------------------- CORS */

/** Parses "https://a.com, https://b.com". Wildcards and non-http(s) values are discarded on purpose. */
export function parseOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const out = new Set<string>();
  for (const part of raw.split(',')) {
    const v = stripTrailing(part.trim(), '/');
    if (!v || v === '*') continue;
    try {
      const u = new URL(v);
      if (u.protocol === 'http:' || u.protocol === 'https:') out.add(u.origin);
    } catch {
      /* ignore garbage */
    }
  }
  return [...out];
}

/**
 * Strict allowlist CORS.
 *  - No list configured: no CORS headers at all, so browsers refuse cross-origin reads. Same-origin
 *    traffic through Nginx is unaffected.
 *  - List configured: only those exact origins get CORS headers, and state-changing requests from any
 *    other browser origin are refused outright. Put your own public origin in the list too.
 */
export function corsAllowlist(allowed: string[]): RequestHandler {
  const set = new Set(allowed);
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin) return next();
    res.vary('Origin');
    const ok = set.has(origin);
    if (ok) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') return res.status(204).end();
      return next();
    }
    if (set.size > 0 && req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
    next();
  };
}

/* ------------------------------------------------------------------- inputs */

/** Own-property id format used for customers, orders and enquiries (8 random bytes, hex). */
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v);

/** Control characters and bidirectional overrides: never legitimate in names, addresses or notes. */
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
export const stripInvisible = (s: string) => s.replace(INVISIBLE, '');

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Secrets are compared byte-for-byte later, so they are never rewritten here. */
const UNTOUCHED_KEYS = new Set(['password', 'code', 'challenge', 'token']);

/** Returns an error message when the value is unsafe, otherwise null. Cleans strings in place. */
function scrub(v: any, depth: number, key = ''): string | null {
  if (depth > 12) return 'Data is nested too deeply.';
  if (typeof v === 'string') return null; // strings are rewritten by the parent
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      if (typeof v[i] === 'string') {
        if (!UNTOUCHED_KEYS.has(key)) v[i] = stripInvisible(v[i]);
      } else {
        const err = scrub(v[i], depth + 1, key);
        if (err) return err;
      }
    }
    return null;
  }
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) {
      if (FORBIDDEN_KEYS.has(k)) return 'Invalid data.';
      if (typeof v[k] === 'string') {
        if (!UNTOUCHED_KEYS.has(k)) v[k] = stripInvisible(v[k]);
      } else {
        const err = scrub(v[k], depth + 1, k);
        if (err) return err;
      }
    }
  }
  return null;
}

/** After JSON parsing: reject prototype-pollution keys and absurd nesting, strip invisible characters. */
export function sanitizeBody(): RequestHandler {
  return (req, res, next) => {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      const err = scrub(req.body, 0);
      if (err) return res.status(400).json({ error: err });
    }
    next();
  };
}

/** Rejects bodies that claim to be something other than JSON on routes that expect JSON. */
export function jsonOnly(): RequestHandler {
  return (req, res, next) => {
    const hasBody = Number(req.headers['content-length'] || 0) > 0 || req.headers['transfer-encoding'];
    if (hasBody && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send JSON.' });
    }
    next();
  };
}

/**
 * Express 4 does not catch a rejected promise from an async handler, so a database error would hang the
 * request. Wrap every handler that awaits something.
 */
export const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

/* ------------------------------------------------------------------- errors */

/** Never leaks a stack trace, SQL, file path or secret. The id lets you find the full detail in the logs. */
export function errorHandler(onServerError?: (req: Request, err: any) => void) {
  return (err: any, req: Request, res: Response, next: NextFunction) => {
    const id = (req as any).id;
    console.error('Request failed:', id, req.method, req.path, err);
    if (res.headersSent) return next(err);
    const status = Number(err?.status || err?.statusCode) || 500;
    if (status >= 500) onServerError?.(req, err);
    const message =
      status === 413 ? 'Too large.' : status === 415 ? 'Unsupported content type.' : status < 500 ? 'Bad request.' : 'Server error.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message, ...(id ? { requestId: id } : {}) });
  };
}
