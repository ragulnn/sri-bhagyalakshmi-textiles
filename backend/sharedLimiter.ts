import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { Db } from './db.js';

/**
 * Rate limiting whose counters live in PostgreSQL, so every replica sees the same numbers. Used for the
 * sensitive endpoints (logins, 2FA, sign-up, orders, coupons, enquiries, webhooks), where an attacker
 * must not be able to multiply their allowance by hitting different replicas.
 *
 * The broad per-IP ceiling on the whole API stays in memory (security.ts): it is a coarse flood guard,
 * and a database write for every image request would cost more than it protects.
 */
export interface Limiter {
  isLimited(key: string, max: number, windowMs: number): Promise<boolean>;
  hit(key: string, windowMs: number): Promise<void>;
  /** Atomically counts one hit unless the key is already at `max`. Returns true when REFUSED. */
  consume(key: string, max: number, windowMs: number): Promise<boolean>;
  reset(key: string): Promise<void>;
  retryAfter(key: string, windowMs: number): Promise<number>;
}

const SYS = { role: 'system' } as const;
const secs = (ms: number) => ms / 1000;

export class PgLimiter implements Limiter {
  private inserts = 0;
  constructor(private db: Db) {}

  async isLimited(key: string, max: number, windowMs: number) {
    const r = await this.db.q(SYS, `SELECT count(*)::int AS n FROM rate_hits WHERE key = $1 AND at > clock_timestamp() - make_interval(secs => $2)`, [key, secs(windowMs)]);
    return r[0].n >= max;
  }

  async hit(key: string, _windowMs: number) {
    await this.db.q(SYS, `INSERT INTO rate_hits (key) VALUES ($1)`, [key]);
    await this.maybePrune();
  }

  async consume(key: string, max: number, windowMs: number) {
    // The advisory lock serialises everyone consuming the SAME key (on any replica), so the count and the
    // insert behave as one step. Without it two concurrent callers could both see "6 of 7 used" and both pass.
    const allowed = await this.db.tx(SYS, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
      const r = await c.query(
        `WITH c AS (SELECT count(*)::int AS n FROM rate_hits WHERE key = $1 AND at > clock_timestamp() - make_interval(secs => $2))
         INSERT INTO rate_hits (key) SELECT $1 FROM c WHERE c.n < $3 RETURNING 1`,
        [key, secs(windowMs), max]
      );
      return r.rows.length === 1;
    });
    await this.maybePrune();
    return !allowed;
  }

  async reset(key: string) {
    await this.db.q(SYS, `DELETE FROM rate_hits WHERE key = $1`, [key]);
  }

  async retryAfter(key: string, windowMs: number) {
    const r = await this.db.q(
      SYS,
      `SELECT extract(epoch FROM (min(at) + make_interval(secs => $2) - clock_timestamp())) AS s FROM rate_hits WHERE key = $1 AND at > clock_timestamp() - make_interval(secs => $2)`,
      [key, secs(windowMs)]
    );
    return Math.max(1, Math.ceil(Number(r[0]?.s) || 1));
  }

  /** Old rows are useless after the longest window we use (1h); trim now and then. */
  private async maybePrune() {
    if (++this.inserts % 200 !== 0) return;
    try {
      await this.db.q(SYS, `DELETE FROM rate_hits WHERE at < clock_timestamp() - interval '2 hours'`);
    } catch { /* housekeeping only */ }
  }
}

/** Express middleware version of the shared limiter (429 + Retry-After). */
export function sharedRateLimit(
  limiter: Limiter,
  opts: { name: string; max: number; windowMs: number; key?: (req: Request) => string; onLimit?: (req: Request) => void }
): RequestHandler {
  const check = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const key = `${opts.name}:${opts.key ? opts.key(req) : req.ip || 'unknown'}`;
      if (await limiter.consume(key, opts.max, opts.windowMs)) {
        res.setHeader('Retry-After', String(await limiter.retryAfter(key, opts.windowMs)));
        opts.onLimit?.(req);
        res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
  // Express expects a handler that returns nothing; errors are already routed to next() above.
  return (req, res, next) => {
    check(req, res, next).catch(next);
  };
}
