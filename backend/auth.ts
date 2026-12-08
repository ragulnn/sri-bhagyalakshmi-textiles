import { Express, Request, Response, NextFunction, RequestHandler } from 'express';
import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { promisify } from 'util';
import { bearerToken, isId, clientInfo, asyncRoute, sha256hex } from './security.js';
import { looksLikeEmail } from './textUtil.js';
import { PgLimiter, type Limiter } from './sharedLimiter.js';
import { noopAudit, maskPhone, type AuditLog } from './audit.js';
import { setCtx, type Db } from './db.js';

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

interface UserRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  pw_salt: string;
  pw_hash: string;
  favourites: string[];
  addresses: string[];
  cart: any[];
  updates_opt_in: boolean;
  consent_privacy: boolean;
  created_at: Date;
}

const SESSION_DAYS = 30;
const MAX_SESSIONS_PER_USER = 10;
const SYS = { role: 'system' } as const;

/** 10-digit Indian mobile number, accepting +91 / 91 / 0 prefixes. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export function setupAuth(app: Express, db: Db, requireAdmin: RequestHandler, audit: AuditLog = noopAudit, limiter: Limiter = new PgLimiter(db)) {
  const HOUR = 60 * 60 * 1000;
  const QUARTER = 15 * 60 * 1000;

  /* ---------- helpers ---------- */
  const hashPw = async (pw: string) => {
    const salt = crypto.randomBytes(16);
    const h = await scrypt(pw, salt, 64);
    return { pwSalt: salt.toString('hex'), pwHash: h.toString('hex') };
  };
  const DUMMY = { salt: crypto.randomBytes(16), hash: Buffer.alloc(64) };
  const checkPw = async (u: UserRow | undefined, pw: string) => {
    const salt = u ? Buffer.from(u.pw_salt, 'hex') : DUMMY.salt; // same work for unknown phones
    const h = await scrypt(pw, salt, 64);
    const expected = u ? Buffer.from(u.pw_hash, 'hex') : DUMMY.hash;
    return crypto.timingSafeEqual(h, expected) && !!u;
  };

  const pub = (u: UserRow) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    email: u.email,
    address: u.address,
    favourites: u.favourites,
    addresses: Array.isArray(u.addresses) ? u.addresses : [],
    cart: Array.isArray(u.cart) ? u.cart : [],
    updatesOptIn: !!u.updates_opt_in,
    consentPrivacy: !!u.consent_privacy,
    createdAt: new Date(u.created_at).toISOString()
  });

  /** Must run as the system role: sessions are never visible to customers or admins directly. */
  const newSession = async (c: PoolClient, uid: string) => {
    await c.query('DELETE FROM customer_sessions WHERE expires_at < now()');
    await c.query(
      `DELETE FROM customer_sessions WHERE token_hash IN (SELECT token_hash FROM customer_sessions WHERE user_id = $1 ORDER BY expires_at DESC OFFSET $2)`,
      [uid, MAX_SESSIONS_PER_USER - 1]
    );
    const token = crypto.randomBytes(32).toString('hex');
    await c.query(`INSERT INTO customer_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`, [sha256hex(token), uid, SESSION_DAYS]);
    return token;
  };

  const userIdFromReq = async (req: Request): Promise<string | null> => {
    const t = bearerToken(req);
    if (!t) return null;
    const r = await db.q(SYS, `SELECT s.user_id FROM customer_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha256hex(t)]);
    return r[0]?.user_id ?? null;
  };

  const requireUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const uid = await userIdFromReq(req);
      if (!uid) return res.status(401).json({ error: 'Please log in.' });
      (req as any).uid = uid;
      (req as any).identity = { role: 'customer', id: uid };
      next();
    } catch (error) {
      next(error);
    }
  };

  const cleanText = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.trim().length <= max ? v.trim() : null;

  const validEmail = (e: string) => e === '' || (e.length <= 150 && looksLikeEmail(e));

  /** A list of saved delivery addresses: up to 10, each up to 500 characters. Returns null when the input is not valid. */
  const cleanAddresses = (v: unknown): string[] | null => {
    if (!Array.isArray(v) || v.length > 10) return null;
    const out: string[] = [];
    for (const a of v) {
      if (typeof a !== 'string' || a.trim().length > 500) return null;
      const t = a.trim();
      if (t && !out.includes(t)) out.push(t);
    }
    return out;
  };

  /* ---------- customer routes ---------- */
  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    const ip = req.ip || 'x';
    if (await limiter.isLimited('reg:' + ip, 10, HOUR)) {
      return res.status(429).json({ error: 'Too many sign-ups. Please try again later.' });
    }
    await limiter.hit('reg:' + ip, HOUR);

    const b = req.body || {};
    const name = cleanText(b.name, 100);
    const phone = normalizePhone(b.phone);
    const email = cleanText(b.email ?? '', 150);
    const address = cleanText(b.address ?? '', 500);
    const password = typeof b.password === 'string' ? b.password : '';
    const consent = b.consentPrivacy === true;
    const optIn = b.updatesOptIn === true;

    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    if (email === null || !validEmail(email)) return res.status(400).json({ error: 'Enter a valid email or leave it empty.' });
    if (address === null) return res.status(400).json({ error: 'Address is too long.' });
    if (password.length < 8 || password.length > 200) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const { pwSalt, pwHash } = await hashPw(password);
    const id = crypto.randomBytes(8).toString('hex');
    // The UNIQUE constraint on phone settles simultaneous sign-ups, on any replica.
    const created = await db.tx(SYS, async (c) => {
      const ins = await c.query(
        `INSERT INTO users (id, name, phone, email, address, addresses, pw_salt, pw_hash, updates_opt_in, consent_privacy)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10)
         ON CONFLICT (phone) DO NOTHING RETURNING *`,
        [id, name, phone, email, address, JSON.stringify(address ? [address] : []), pwSalt, pwHash, optIn, consent]
      );
      if (!ins.rows[0]) return null;
      return { user: ins.rows[0] as UserRow, token: await newSession(c, id) };
    });
    if (!created) return res.status(409).json({ error: 'This phone number already has an account. Please log in.' });
    audit.record({ kind: 'customer', action: 'customer.registered', actor: { role: 'customer', id }, ...clientInfo(req) });
    res.json({ token: created.token, user: pub(created.user) });
  }));

  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const ip = req.ip || 'x';
    const phone = normalizePhone(req.body?.phone);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const k1 = 'login-ip:' + ip;
    const k2 = 'login:' + ip + ':' + (phone || 'none');
    const lockedKey = (await limiter.isLimited(k2, 5, QUARTER)) ? k2 : (await limiter.isLimited(k1, 20, QUARTER)) ? k1 : '';
    if (lockedKey) {
      audit.record({ kind: 'security', action: 'customer.login_rate_limited', outcome: 'denied', target: maskPhone(phone), ...clientInfo(req) });
      res.setHeader('Retry-After', String(await limiter.retryAfter(lockedKey, QUARTER)));
      return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    }
    const user: UserRow | undefined = phone ? (await db.q<UserRow>(SYS, 'SELECT * FROM users WHERE phone = $1', [phone]))[0] : undefined;
    const ok = password.length <= 200 && (await checkPw(user, password));
    if (!ok || !user) {
      await limiter.hit(k1, QUARTER);
      await limiter.hit(k2, QUARTER);
      audit.record({ kind: 'security', action: 'customer.login_failed', outcome: 'failure', target: maskPhone(phone), ...clientInfo(req) });
      return res.status(401).json({ error: 'Wrong phone number or password.' });
    }
    const token = await db.tx(SYS, (c) => newSession(c, user.id));
    audit.record({ kind: 'customer', action: 'customer.login', actor: { role: 'customer', id: user.id }, ...clientInfo(req) });
    res.json({ token, user: pub(user) });
  }));

  app.post('/api/auth/logout', asyncRoute(async (req, res) => {
    const t = bearerToken(req);
    if (t) await db.q(SYS, 'DELETE FROM customer_sessions WHERE token_hash = $1', [sha256hex(t)]);
    res.json({ ok: true });
  }));

  // Every /api/me/* route (including ones in other modules, mounted later) needs a valid customer session.
  // A customer only ever reaches their own record: the user id comes from the session, never from the URL,
  // and the database independently refuses any row that is not theirs (row-level security).
  app.use('/api/me', requireUser);
  const asCustomer = (req: Request) => ({ role: 'customer' as const, userId: (req as any).uid as string });

  app.get('/api/me', asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const u = (await db.q<UserRow>(asCustomer(req), 'SELECT * FROM users WHERE id = $1', [(req as any).uid]))[0];
    if (!u) return res.status(401).json({ error: 'Please log in.' });
    res.json({ user: pub(u) });
  }));

  app.put('/api/me', asyncRoute(async (req, res) => {
    const b = req.body || {};
    const name = cleanText(b.name, 100);
    const email = cleanText(b.email ?? '', 150);
    const address = cleanText(b.address ?? '', 500);
    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (email === null || !validEmail(email)) return res.status(400).json({ error: 'Enter a valid email or leave it empty.' });
    if (address === null) return res.status(400).json({ error: 'Address is too long.' });
    // The page sends the whole saved-address list; the single `address` column keeps the first one for older clients.
    let addresses: string[] | null = null;
    if (b.addresses !== undefined) {
      addresses = cleanAddresses(b.addresses);
      if (!addresses) return res.status(400).json({ error: 'Saved addresses are invalid (up to 10, each up to 500 characters).' });
    }
    const optIn = typeof b.updatesOptIn === 'boolean' ? b.updatesOptIn : null;
    const u = (await db.q<UserRow>(
      asCustomer(req),
      `UPDATE users SET name = $2, email = $3, address = $4,
              addresses = COALESCE($5::jsonb, addresses), updates_opt_in = COALESCE($6::boolean, updates_opt_in)
        WHERE id = $1 RETURNING *`,
      [(req as any).uid, name, email, addresses ? (addresses[0] ?? '') : address, addresses ? JSON.stringify(addresses) : null, optIn]
    ))[0];
    if (!u) return res.status(401).json({ error: 'Please log in.' });
    res.json({ user: pub(u) });
  }));

  // The signed-in bag, so it follows the customer to any phone or computer.
  app.put('/api/me/cart', asyncRoute(async (req, res) => {
    const items = req.body?.items;
    const ok =
      Array.isArray(items) &&
      items.length <= 100 &&
      items.every(
        (i: any) =>
          i && typeof i === 'object' && typeof i.id === 'string' && i.id.length > 0 && i.id.length <= 80 &&
          (i.colour === undefined || (typeof i.colour === 'string' && i.colour.length <= 80)) &&
          Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 99
      );
    if (!ok) return res.status(400).json({ error: 'Invalid bag.' });
    const clean = items.map((i: any) => ({ id: i.id, colour: i.colour ?? '', qty: i.qty }));
    const u = (await db.q<UserRow>(asCustomer(req), 'UPDATE users SET cart = $2::jsonb WHERE id = $1 RETURNING cart', [(req as any).uid, JSON.stringify(clean)]))[0];
    if (!u) return res.status(401).json({ error: 'Please log in.' });
    res.json({ cart: u.cart });
  }));

  app.put('/api/me/favourites', asyncRoute(async (req, res) => {
    const ids = req.body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > 500 ||
      ids.some((i) => typeof i !== 'string' || i.length === 0 || i.length > 100)
    ) {
      return res.status(400).json({ error: 'Invalid favourites.' });
    }
    const unique = Array.from(new Set<string>(ids));
    const u = (await db.q<UserRow>(asCustomer(req), 'UPDATE users SET favourites = $2::jsonb WHERE id = $1 RETURNING favourites', [(req as any).uid, JSON.stringify(unique)]))[0];
    if (!u) return res.status(401).json({ error: 'Please log in.' });
    res.json({ favourites: u.favourites });
  }));

  /* ---------- admin routes (customer data) ---------- */
  app.get('/api/admin/customers', requireAdmin, asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const rows = await db.q<UserRow>({ role: 'admin' }, 'SELECT * FROM users ORDER BY created_at DESC');
    res.json({ customers: rows.map(pub) });
  }));

  app.post('/api/admin/customers/:id/password', requireAdmin, asyncRoute(async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Customer not found.' });
    const pw = typeof req.body?.password === 'string' ? req.body.password : '';
    const found = await db.q<UserRow>({ role: 'admin' }, 'SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (!found[0]) return res.status(404).json({ error: 'Customer not found.' });
    if (pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    const { pwSalt, pwHash } = await hashPw(pw);
    await db.tx({ role: 'admin' }, async (c) => {
      await c.query('UPDATE users SET pw_salt = $2, pw_hash = $3 WHERE id = $1', [req.params.id, pwSalt, pwHash]);
      await setCtx(c, SYS); // sessions are system-only
      await c.query('DELETE FROM customer_sessions WHERE user_id = $1', [req.params.id]);
    });
    audit.fromReq(req, { kind: 'admin', action: 'customer.password_reset', target: req.params.id, details: { phone: maskPhone(found[0].phone) } });
    res.json({ ok: true });
  }));

  app.delete('/api/admin/customers/:id', requireAdmin, asyncRoute(async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Customer not found.' });
    const gone = await db.q<UserRow>({ role: 'admin' }, 'DELETE FROM users WHERE id = $1 RETURNING *', [req.params.id]);
    if (!gone[0]) return res.status(404).json({ error: 'Customer not found.' });
    audit.fromReq(req, { kind: 'admin', action: 'customer.deleted', target: req.params.id, details: { phone: maskPhone(gone[0].phone) } });
    res.json({ ok: true });
  }));

  return { userIdFromReq, requireUser };
}
