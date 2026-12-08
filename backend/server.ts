import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Pool } from 'pg';
import { CATEGORIES, SAREES_DATA } from './seed/sareesData.js';
import { setupAuth } from './auth.js';
import { setupOrders } from './orders.js';
import { setupSettings } from './settings.js';
import { setupEnquiries } from './enquiries.js';
import { setupStorefront } from './storefront.js';
import { otpauthUri } from './twofa.js';
import { createImageStore, IMAGE_NAME } from './storage.js';
import {
  RateLimiter, rateLimit, securityHeaders, requestId, httpsOnly, corsAllowlist, parseOrigins,
  sanitizeBody, jsonOnly, errorHandler, bearerToken, clientInfo, asyncRoute
} from './security.js';
import { createAuditLog, pgAuditSink, diffCatalogue } from './audit.js';
import { createAdminSessions, requireAdminFactory, adminGate } from './adminAuth.js';
import { createAdminConfig } from './adminConfig.js';
import { Db, migrate } from './db.js';
import { createCatalogue, validate } from './catalogue.js';
import { PgLimiter } from './sharedLimiter.js';
import { importLegacyJson } from './legacyImport.js';
import { checkUpload } from './upload.js';
import { setupWebhooks, SCHEMES } from './webhooks.js';

const PORT = Number(process.env.PORT) || 3000;
// The container starts without --prod but with NODE_ENV=production; either one means production.
// (Before this, the Docker image skipped every production safety check below.)
const IS_PROD = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json'); // read once, only to import data from the previous version
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://textiles_user:change-me@database:5432/textiles';
// DATABASE_SSL=require for managed Postgres (Azure, Render, RDS). "no-verify" only for self-signed test servers.
const dbSsl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: true } : process.env.DATABASE_SSL === 'no-verify' ? { rejectUnauthorized: false } : undefined;
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  ssl: dbSsl,
  // A runaway or hostile query must not be able to hold the database hostage.
  statement_timeout: 15_000,
  idle_in_transaction_session_timeout: 15_000,
  connectionTimeoutMillis: 10_000
});
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const FORCE_HTTPS = process.env.FORCE_HTTPS === 'true';
const ADMIN_SESSION_MS = Math.max(1, Number(process.env.ADMIN_SESSION_HOURS) || 8) * 60 * 60 * 1000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';

if (IS_PROD) {
  process.env.NODE_ENV = 'production'; // hides stack traces from error responses
  if (!process.env.ADMIN_PASSWORD || ADMIN_PASSWORD === 'admin123' || ADMIN_PASSWORD.length < 8) {
    console.error('Refusing to start: set ADMIN_PASSWORD to a strong password of at least 8 characters.');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL || /change-me/i.test(DATABASE_URL)) {
    console.error('Refusing to start: set DATABASE_URL with a real database password (the built-in default is public).');
    process.exit(1);
  }
  if (ADMIN_PASSWORD.length < 12) console.warn('WARNING: ADMIN_PASSWORD is shorter than 12 characters. Use a long random passphrase.');
  if (WEBHOOK_SECRET && WEBHOOK_SECRET.length < 16) {
    console.error('Refusing to start: WEBHOOK_SECRET must be at least 16 characters.');
    process.exit(1);
  }
}

const imageStore = createImageStore(UPLOAD_DIR);
console.log(`Image storage: ${imageStore.kind}`);

/* ---------- shared state: PostgreSQL ---------- */
// Everything that must be identical on every replica (customers, orders, sessions, settings, the audit log,
// rate-limit counters, 2FA state, webhook replay) lives in the database, never on this container's disk.
const db = new Db(pool);
const catalogue = createCatalogue(db, () => ({ categories: CATEGORIES as any, sarees: SAREES_DATA as any }), STORE_FILE);
const limiter = new RateLimiter(); // coarse, per-replica flood guard only
const shared = new PgLimiter(db); // exact limits for sensitive endpoints, counted across all replicas
const QUARTER = 15 * 60 * 1000;
const LOGIN_PER_IP = 5;
// Across ALL addresses, so a botnet that rotates IPs still hits a wall. High enough that the owner
// is never locked out by normal use; override with ADMIN_LOGIN_GLOBAL_MAX.
const LOGIN_GLOBAL_MAX = Math.max(10, Number(process.env.ADMIN_LOGIN_GLOBAL_MAX) || 100);

const digest = (s: string) => crypto.createHash('sha256').update(s).digest();

const audit = createAuditLog(pgAuditSink(db), { hmacKey: process.env.AUDIT_HMAC_KEY });
const adminSessions = createAdminSessions(db, ADMIN_SESSION_MS);
const requireAdmin = requireAdminFactory(adminSessions, audit);
const adminConfig = createAdminConfig(db);

/* ---------- app ---------- */
async function main() {
  // Schema first. MIGRATION_DATABASE_URL (the database owner) may differ from DATABASE_URL (the restricted app role).
  const migrationPool = process.env.MIGRATION_DATABASE_URL ? new Pool({ connectionString: process.env.MIGRATION_DATABASE_URL, ssl: dbSsl }) : pool;
  const migrated = await migrate(migrationPool);
  if (migrationPool !== pool) await migrationPool.end();
  if (migrated.applied.length) console.log('Applied migrations:', migrated.applied.join(', '));
  await catalogue.ensure();
  const imported = await importLegacyJson(db, DATA_DIR);
  if (imported) {
    console.log('Imported data from the previous JSON files:', JSON.stringify(imported));
    audit.record({ kind: 'system', action: 'legacy_import', details: { ...imported } });
  }

  const app = express();
  app.disable('x-powered-by');
  // Set TRUST_PROXY to the number of proxies in front of this process (Container Apps ingress, Nginx...)
  // so limits and logs see each visitor's own address instead of the proxy's.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

  app.use(requestId());
  app.use(securityHeaders());
  app.use(httpsOnly(FORCE_HTTPS));
  app.get('/healthz', (_req, res) => res.type('text').send('ok'));
  // Readiness: only "ready" while the database answers, so a replica that lost it is taken out of rotation.
  app.get('/readyz', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.type('text').send('ready');
    } catch {
      res.status(503).type('text').send('database unavailable');
    }
  });
  app.use(corsAllowlist(parseOrigins(process.env.CORS_ALLOWED_ORIGINS)));

  // Broad per-address ceiling for the whole API. Sensitive routes have much tighter, shared limits of their own.
  app.use(
    '/api',
    rateLimit(limiter, {
      name: 'api',
      max: Math.max(60, Number(process.env.API_RATE_LIMIT_PER_MIN) || 600),
      windowMs: 60_000,
      onLimit: (req) => audit.record({ kind: 'security', action: 'api.rate_limited', outcome: 'denied', target: req.path, ...clientInfo(req) })
    })
  );

  // Webhooks need the exact raw bytes to verify a signature, so they are mounted before any JSON parser.
  if (WEBHOOK_SECRET) {
    const style = SCHEMES[process.env.WEBHOOK_STYLE || 'generic'];
    if (!style) throw new Error(`WEBHOOK_STYLE must be one of: ${Object.keys(SCHEMES).join(', ')}`);
    setupWebhooks(app, { secret: WEBHOOK_SECRET, scheme: style, audit, limiter: shared, db });
  }

  // Fail-closed admin gate. It runs BEFORE any body parser, so an unauthenticated caller cannot make the
  // server read or parse a large body, and any /api/admin route added later is protected by default.
  app.use('/api/admin', adminGate(requireAdmin));

  // Input handling: small JSON by default, a larger limit only where the data really is large.
  app.use(['/api/admin/store', '/api/admin/storefront'], express.json({ limit: '2mb' }), sanitizeBody());
  app.use('/api', (req, res, next) => (req.path === '/admin/upload' ? next() : jsonOnly()(req, res, next)));
  app.use('/api', express.json({ limit: '100kb' }));
  app.use('/api', sanitizeBody());

  app.get('/api/store', asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await catalogue.read({ role: 'guest' }));
  }));

  /* ----- admin login ----- */
  app.post('/api/admin/login', asyncRoute(async (req, res) => {
    const { ip, ua } = clientInfo(req);
    const ipKey = 'admin-login:' + ip;
    const globalKey = 'admin-login:*';
    const ipLocked = await shared.isLimited(ipKey, LOGIN_PER_IP, QUARTER);
    if (ipLocked || (await shared.isLimited(globalKey, LOGIN_GLOBAL_MAX, QUARTER))) {
      audit.record({ kind: 'security', action: ipLocked ? 'admin.login_rate_limited' : 'admin.login_global_limit', outcome: 'denied', ip, ua });
      res.setHeader('Retry-After', String(await shared.retryAfter(ipLocked ? ipKey : globalKey, QUARTER)));
      return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    }
    const given = typeof req.body?.password === 'string' ? req.body.password : '';
    if (crypto.timingSafeEqual(digest(given), digest(ADMIN_PASSWORD))) {
      await shared.reset(ipKey);
      if (await adminConfig.enabled()) {
        const challenge = await adminConfig.newChallenge();
        audit.record({ kind: 'admin', action: 'admin.login_password_ok', outcome: 'success', actor: { role: 'admin' }, ip, ua, details: { awaiting2fa: true } });
        return res.json({ need2fa: true, challenge });
      }
      const { token, id } = await adminSessions.create(ip);
      audit.record({ kind: 'admin', action: 'admin.login', actor: { role: 'admin', id }, ip, ua, details: { twofa: false } });
      return res.json({ token });
    }
    await shared.hit(ipKey, QUARTER);
    await shared.hit(globalKey, QUARTER);
    audit.record({ kind: 'security', action: 'admin.login_failed', outcome: 'failure', ip, ua });
    if (await shared.isLimited(ipKey, LOGIN_PER_IP, QUARTER)) {
      audit.record({ kind: 'security', action: 'admin.login_locked_out', outcome: 'denied', ip, ua, details: { minutes: 15 } });
    }
    res.status(401).json({ error: 'Wrong password.' });
  }));

  /* ----- 2-step login ----- */
  const tfaKey = (ip: string) => 'admin-2fa:' + ip;
  const tfaLocked = (ip: string) => shared.isLimited(tfaKey(ip), 5, QUARTER);
  const tfaFail = (ip: string) => shared.hit(tfaKey(ip), QUARTER);

  app.post('/api/admin/login/2fa', asyncRoute(async (req, res) => {
    const { ip, ua } = clientInfo(req);
    if (await tfaLocked(ip)) {
      audit.record({ kind: 'security', action: 'admin.2fa_rate_limited', outcome: 'denied', ip, ua });
      res.setHeader('Retry-After', String(await shared.retryAfter(tfaKey(ip), QUARTER)));
      return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    }
    const challenge = req.body?.challenge;
    if (!(await adminConfig.challengeValid(challenge))) return res.status(401).json({ error: 'Login expired. Please start again.' });
    if (await adminConfig.checkSecondFactor(req.body?.code)) {
      await adminConfig.challengeDone(challenge);
      await shared.reset(tfaKey(ip));
      const { token, id } = await adminSessions.create(ip);
      audit.record({ kind: 'admin', action: 'admin.login', actor: { role: 'admin', id }, ip, ua, details: { twofa: true } });
      return res.json({ token });
    }
    await tfaFail(ip);
    audit.record({ kind: 'security', action: 'admin.2fa_failed', outcome: 'failure', ip, ua });
    await adminConfig.challengeFailed(challenge);
    res.status(401).json({ error: 'Wrong code.' });
  }));

  app.get('/api/admin/2fa/status', requireAdmin, asyncRoute(async (_req, res) => {
    res.json(await adminConfig.status());
  }));

  app.post('/api/admin/2fa/setup', requireAdmin, asyncRoute(async (_req, res) => {
    const r = await adminConfig.beginSetup();
    if ('error' in r) return res.status(400).json({ error: r.error });
    res.json({ secret: r.secret, uri: otpauthUri(r.secret, 'admin', 'Sri Bhagyalakshmi Textiles') });
  }));

  app.post('/api/admin/2fa/enable', requireAdmin, asyncRoute(async (req, res) => {
    const ip = req.ip || 'x';
    if (await tfaLocked(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    const r = await adminConfig.finishSetup(req.body?.code);
    if ('error' in r) {
      await tfaFail(ip);
      return res.status(400).json({ error: r.error });
    }
    audit.fromReq(req, { kind: 'admin', action: 'admin.2fa_enabled' });
    res.json({ backupCodes: r.backupCodes });
  }));

  app.post('/api/admin/2fa/disable', requireAdmin, asyncRoute(async (req, res) => {
    const ip = req.ip || 'x';
    if (await tfaLocked(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    const given = typeof req.body?.password === 'string' ? req.body.password : '';
    const pwOk = crypto.timingSafeEqual(digest(given), digest(ADMIN_PASSWORD));
    if (!pwOk || !(await adminConfig.checkSecondFactor(req.body?.code))) {
      await tfaFail(ip);
      audit.fromReq(req, { kind: 'security', action: 'admin.2fa_disable_failed', outcome: 'failure' });
      return res.status(401).json({ error: 'Password or code is wrong.' });
    }
    await adminConfig.disable();
    audit.fromReq(req, { kind: 'admin', action: 'admin.2fa_disabled' });
    res.json({ ok: true });
  }));

  app.post('/api/admin/logout', asyncRoute(async (req, res) => {
    const id = await adminSessions.revoke(bearerToken(req));
    if (id) audit.record({ kind: 'admin', action: 'admin.logout', actor: { role: 'admin', id }, ...clientInfo(req) });
    res.json({ ok: true });
  }));

  app.put('/api/admin/store', requireAdmin, asyncRoute(async (req, res) => {
    const result = validate(req.body);
    if (typeof result === 'string') return res.status(400).json({ error: result });
    try {
      const before = await catalogue.replace(result, { role: 'admin' });
      const diff = diffCatalogue(before, result);
      // Who changed which product, price or stock level, with the old and new values.
      audit.fromReq(req, { kind: 'admin', action: 'catalogue.saved', details: { summary: diff.summary, changes: diff.changes } });
      res.json({ ok: true });
    } catch (error) {
      console.error('Database write failed:', error);
      return res.status(500).json({ error: 'Could not save catalogue to the database.' });
    }
  }));

  const UPLOAD_LIMIT_MB = Math.min(25, Math.max(1, Number(process.env.UPLOAD_MAX_MB) || 12));
  app.post(
    '/api/admin/upload',
    requireAdmin,
    express.raw({ type: 'image/*', limit: `${UPLOAD_LIMIT_MB}mb` }),
    asyncRoute(async (req, res) => {
      const buf = req.body as Buffer;
      const check = checkUpload(buf, req.headers['content-type']);
      if ('error' in check) {
        audit.fromReq(req, {
          kind: 'security',
          action: 'upload.rejected',
          outcome: 'denied',
          details: { reason: check.error, bytes: Buffer.isBuffer(buf) ? buf.length : 0, declaredType: String(req.headers['content-type'] || '').slice(0, 60) }
        });
        return res.status(400).json({ error: check.error });
      }
      // The name is generated here: nothing the client sends ever becomes part of a path.
      const name = `${crypto.randomBytes(12).toString('hex')}.${check.ext}`;
      try {
        await imageStore.save(name, buf);
      } catch (error) {
        console.error('Image upload failed:', error);
        return res.status(500).json({ error: 'Could not save the image. Please try again.' });
      }
      audit.fromReq(req, { kind: 'admin', action: 'upload.created', target: name, details: { bytes: buf.length, type: check.ext } });
      res.json({ url: `/uploads/${name}` });
    })
  );

  setupStorefront(app, db, requireAdmin, audit);
  const { userIdFromReq } = setupAuth(app, db, requireAdmin, audit, shared);
  const { getSettings } = setupSettings(app, db, requireAdmin, audit);
  setupOrders(app, db, requireAdmin, catalogue, userIdFromReq, getSettings, audit, shared);
  setupEnquiries(app, db, requireAdmin, getSettings, audit, shared);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  app.get(
    '/uploads/:name',
    rateLimit(limiter, { name: 'uploads', max: 1500, windowMs: 60_000 }),
    async (req, res, next) => {
      const name = req.params.name;
      if (!IMAGE_NAME.test(name)) return res.status(404).end();
      try {
        const img = await imageStore.open(name);
        if (!img) return res.status(404).end();
        res.setHeader('Content-Type', img.contentType);
        if (img.size !== undefined) res.setHeader('Content-Length', String(img.size));
        if (img.etag) res.setHeader('ETag', img.etag);
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Even if a hostile file ever got in, a browser opening it directly may not run anything from it.
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader('Content-Disposition', 'inline');
        img.stream.on('error', (e) => { console.error('Image stream failed:', e); res.destroy(); });
        img.stream.pipe(res);
      } catch (e) {
        next(e);
      }
    }
  );

  // The frontend is served by the dedicated Nginx container.
  // This service only handles API routes and uploaded media.

  // Never leak stack traces or internals
  app.use(
    errorHandler((req, err) =>
      audit.record({
        kind: 'security',
        action: 'server.error',
        outcome: 'failure',
        target: `${req.method} ${req.path}`,
        details: { requestId: (req as any).id, type: String(err?.code || err?.name || 'Error').slice(0, 60) },
        ...clientInfo(req)
      })
    )
  );

  await checkDatabaseRole();

  const chain = await audit.verify();
  if (!chain.ok) console.error(`!! AUDIT LOG FAILED VERIFICATION at entry ${chain.line}: ${chain.error}`);
  audit.record({
    kind: 'system',
    action: 'server.started',
    details: {
      production: IS_PROD,
      storage: imageStore.kind,
      forceHttps: FORCE_HTTPS,
      corsOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS).length,
      webhooks: !!WEBHOOK_SECRET,
      auditChainOk: chain.ok,
      auditEntries: chain.entries,
      auditKeyed: !!process.env.AUDIT_HMAC_KEY
    }
  });
  if (!chain.ok) audit.record({ kind: 'security', action: 'audit.chain_broken', outcome: 'failure', details: { entry: chain.line, error: chain.error } });
  if (IS_PROD && !process.env.AUDIT_HMAC_KEY) console.warn('NOTE: set AUDIT_HMAC_KEY so the audit log cannot be silently rewritten by anyone with database access.');

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\nShop:   http://localhost:${PORT}`);
    console.log(`Admin:  http://localhost:${PORT}/#/admin`);
    if (ADMIN_PASSWORD === 'admin123') {
      console.log('\n!! Using the default admin password. Create a .env file with ADMIN_PASSWORD=your-own-password\n');
    }
  });

  // Replicas are stopped and started by the platform (scale-in, deploys): finish in-flight requests and
  // write out any pending audit entries before exiting.
  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal} received: shutting down`);
    server.close(async () => {
      try { await audit.flush(); } catch { /* best effort */ }
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

/** Warns when the app connects to Postgres with a role that ignores row-level security. */
async function checkDatabaseRole() {
  try {
    const r = await pool.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
    if (IS_PROD && (r.rows[0]?.rolsuper || r.rows[0]?.rolbypassrls)) {
      console.warn('NOTE: the app connects to PostgreSQL as a role that bypasses row-level security (superuser). Run database/hardening.sql and switch DATABASE_URL to the textiles_app role.');
    }
  } catch {
    /* informational only */
  }
}

main().catch((error) => {
  console.error('Fatal startup error:', error);
  process.exit(1);
});
