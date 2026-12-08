import crypto from 'crypto';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { bearerToken, sha256hex } from './security.js';
import type { AuditLog } from './audit.js';
import { noopAudit } from './audit.js';
import type { Db } from './db.js';

const MAX_SESSIONS = 20;
const SYS = { role: 'system' } as const;

/**
 * Admin sessions live in PostgreSQL so a login on one replica is honoured by every other, and survive a
 * restart. Tokens are 256-bit random values and only their SHA-256 is stored, so a database leak or backup
 * does not hand out working sessions. Sessions end at an absolute deadline.
 */
export function createAdminSessions(db: Db, ttlMs = 8 * 60 * 60 * 1000) {
  return {
    async create(ip = ''): Promise<{ token: string; id: string }> {
      const token = crypto.randomBytes(32).toString('hex');
      const key = sha256hex(token);
      await db.tx(SYS, async (c) => {
        await c.query('DELETE FROM admin_sessions WHERE expires_at < now()');
        // Keep only the newest MAX_SESSIONS-1, so a forgotten stolen session cannot pin the table full.
        await c.query(`DELETE FROM admin_sessions WHERE token_hash IN (SELECT token_hash FROM admin_sessions ORDER BY created_at DESC OFFSET $1)`, [MAX_SESSIONS - 1]);
        await c.query(`INSERT INTO admin_sessions (token_hash, id, ip, expires_at) VALUES ($1, $2, $3, now() + make_interval(secs => $4))`, [key, key.slice(0, 12), ip.slice(0, 64), ttlMs / 1000]);
      });
      return { token, id: key.slice(0, 12) };
    },
    /** Returns the short session id, or null. */
    async validate(token: string): Promise<string | null> {
      if (!token) return null;
      const r = await db.q(SYS, 'SELECT id FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()', [sha256hex(token)]);
      return r[0]?.id ?? null;
    },
    async revoke(token: string): Promise<string | null> {
      if (!token) return null;
      const r = await db.q(SYS, 'DELETE FROM admin_sessions WHERE token_hash = $1 RETURNING id', [sha256hex(token)]);
      return r[0]?.id ?? null;
    },
    async revokeAll() {
      await db.q(SYS, 'DELETE FROM admin_sessions');
    },
    async count(): Promise<number> {
      return (await db.q(SYS, 'SELECT count(*)::int AS n FROM admin_sessions WHERE expires_at > now()'))[0].n;
    }
  };
}
export type AdminSessions = ReturnType<typeof createAdminSessions>;

/** The one gate for every admin API. Authorization is decided here, from the token, on the server. */
export function requireAdminFactory(sessions: AdminSessions, audit: AuditLog = noopAudit): RequestHandler {
  const check = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = bearerToken(req);
      const id = await sessions.validate(token);
      if (!id) {
        audit.fromReq(req, {
          kind: 'security',
          action: 'admin.unauthorized',
          outcome: 'denied',
          target: `${req.method} ${req.path}`,
          details: { tokenPresented: !!token }
        });
        res.status(401).json({ error: 'Please log in again.' });
        return;
      }
      (req as any).identity = { role: 'admin', id };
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

/** Public admin endpoints: everything else under /api/admin is closed unless the guard passes. */
const OPEN_ADMIN_ROUTES = new Set(['POST /login', 'POST /login/2fa', 'POST /logout']);

/**
 * Mounted on `/api/admin` before any admin route exists. If someone later adds an admin route and
 * forgets to attach requireAdmin to it, this gate still refuses anonymous callers: it fails closed.
 */
export function adminGate(guard: RequestHandler): RequestHandler {
  return (req: Request, res, next) => {
    if (OPEN_ADMIN_ROUTES.has(`${req.method} ${req.path}`)) return next();
    return guard(req, res, next);
  };
}
