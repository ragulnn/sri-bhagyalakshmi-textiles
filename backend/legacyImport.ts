import fs from 'fs';
import path from 'path';
import type { PoolClient } from 'pg';
import type { Db } from './db.js';
import { sanitizeSettings } from './settings.js';

/**
 * One-time import of the data the previous version kept in JSON files under DATA_DIR
 * (users.json, orders.json, enquiries.json, site-settings.json, admin.json).
 *
 * Safe to run on every start: each kind of data is imported only when its table is still empty, so it can
 * never overwrite or duplicate anything, and several replicas starting together are serialised by a lock.
 * After a successful import the files are renamed to `*.imported`, so nothing sensitive stays in plain
 * JSON beside the live database (delete them once you are happy with the migration).
 */
const LOCK_KEY = 727_003;
const ID = /^[a-f0-9]{16}$/;
const ORDER_STATUS = new Set(['new', 'confirmed', 'shipped', 'delivered', 'cancelled']);
const ENQ_STATUS = new Set(['new', 'contacted', 'closed']);

function readJson(file: string): any | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}
const iso = (v: unknown) => {
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export interface ImportResult {
  users: number;
  sessions: number;
  orders: number;
  enquiries: number;
  settings: number;
  admin2fa: number;
  skipped: number;
}

export async function importLegacyJson(db: Db, dataDir: string): Promise<ImportResult | null> {
  const files = {
    users: path.join(dataDir, 'users.json'),
    orders: path.join(dataDir, 'orders.json'),
    enquiries: path.join(dataDir, 'enquiries.json'),
    settings: path.join(dataDir, 'site-settings.json'),
    admin: path.join(dataDir, 'admin.json')
  };
  if (!Object.values(files).some((f) => fs.existsSync(f))) return null;

  const result: ImportResult = { users: 0, sessions: 0, orders: 0, enquiries: 0, settings: 0, admin2fa: 0, skipped: 0 };
  const imported: string[] = [];

  await db.tx({ role: 'system' }, async (c: PoolClient) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const empty = async (table: string) => Number((await c.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n) === 0;

    /* ---- customers and their sessions ---- */
    const u = readJson(files.users);
    if (u && (await empty('users'))) {
      for (const user of Object.values<any>(u.users || {})) {
        if (!user || !ID.test(user.id) || typeof user.phone !== 'string' || !user.pwHash || !user.pwSalt) { result.skipped++; continue; }
        const r = await c.query(
          `INSERT INTO users (id, name, phone, email, address, pw_salt, pw_hash, favourites, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) ON CONFLICT DO NOTHING`,
          [user.id, String(user.name || ''), user.phone, String(user.email || ''), String(user.address || ''), user.pwSalt, user.pwHash, JSON.stringify(Array.isArray(user.favourites) ? user.favourites : []), iso(user.createdAt)]
        );
        result.users += r.rowCount || 0;
      }
      const now = Date.now();
      for (const [hash, s] of Object.entries<any>(u.sessions || {})) {
        if (!/^[a-f0-9]{64}$/.test(hash) || !s || typeof s.exp !== 'number' || s.exp < now) continue;
        const r = await c.query(
          `INSERT INTO customer_sessions (token_hash, user_id, expires_at) SELECT $1, id, $3 FROM users WHERE id = $2 ON CONFLICT DO NOTHING`,
          [hash, s.uid, new Date(s.exp)]
        );
        result.sessions += r.rowCount || 0;
      }
      imported.push(files.users);
    }

    /* ---- orders ---- */
    const o = readJson(files.orders);
    if (Array.isArray(o) && (await empty('orders'))) {
      let max = 1000;
      for (const x of o) {
        if (!x || !ID.test(x.id) || !Number.isInteger(x.number) || !ORDER_STATUS.has(x.status) || !x.customer || !Array.isArray(x.items)) { result.skipped++; continue; }
        const r = await c.query(
          `INSERT INTO orders (id, number, created_at, status, customer, user_id, items, coupon, discount_percent, subtotal, discount, shipping, total)
           VALUES ($1,$2,$3,$4,$5::jsonb,(SELECT id FROM users WHERE id = $6),$7::jsonb,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING`,
          [x.id, x.number, iso(x.createdAt), x.status, JSON.stringify(x.customer), x.userId || null, JSON.stringify(x.items), String(x.coupon || ''), num(x.discountPercent), num(x.subtotal), num(x.discount), num(x.shipping), num(x.total)]
        );
        result.orders += r.rowCount || 0;
        max = Math.max(max, x.number);
      }
      await c.query(`SELECT setval('order_number_seq', $1)`, [max]);
      imported.push(files.orders);
    }

    /* ---- enquiries ---- */
    const e = readJson(files.enquiries);
    if (Array.isArray(e) && (await empty('enquiries'))) {
      let max = 0;
      for (const x of e) {
        if (!x || !ID.test(x.id) || !Number.isInteger(x.number) || !ENQ_STATUS.has(x.status) || !x.name || !x.phone) { result.skipped++; continue; }
        const r = await c.query(
          `INSERT INTO enquiries (id, number, created_at, status, name, business, city, phone, category, quantity, note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
          [x.id, x.number, iso(x.createdAt), x.status, String(x.name), String(x.business || ''), String(x.city || ''), String(x.phone), String(x.category || ''), String(x.quantity || ''), String(x.note || '')]
        );
        result.enquiries += r.rowCount || 0;
        max = Math.max(max, x.number);
      }
      if (max > 0) await c.query(`SELECT setval('enquiry_number_seq', $1)`, [max]);
      imported.push(files.enquiries);
    }

    /* ---- site settings ---- */
    const s = readJson(files.settings);
    if (s && (await empty('site_settings'))) {
      const clean = sanitizeSettings(s);
      if (!('error' in clean)) {
        await c.query(`INSERT INTO site_settings (id, data) VALUES (1, $1::jsonb) ON CONFLICT DO NOTHING`, [JSON.stringify(clean.value)]);
        result.settings = 1;
      } else {
        result.skipped++;
      }
      imported.push(files.settings);
    }

    /* ---- admin 2-step login ---- */
    const a = readJson(files.admin);
    if (a && (await empty('admin_config'))) {
      if (a.twofa && typeof a.twofa.secret === 'string') {
        await c.query(`INSERT INTO admin_config (id, data) VALUES (1, $1::jsonb) ON CONFLICT DO NOTHING`, [JSON.stringify({ twofa: a.twofa })]);
        result.admin2fa = 1;
      }
      imported.push(files.admin);
    }
  });

  for (const f of imported) {
    try {
      fs.renameSync(f, f + '.imported');
    } catch {
      /* read-only volume: the emptiness check above still prevents a second import */
    }
  }
  return result;
}
