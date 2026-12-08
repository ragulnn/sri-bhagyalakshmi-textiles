import type { Express, RequestHandler } from 'express';
import { asyncRoute } from './security.js';
import { noopAudit, diffCatalogue, type AuditLog } from './audit.js';
import type { Db } from './db.js';

/**
 * The catalogue the storefront page shows (designs, colours, photos) and the collection names.
 * Visitors read it from GET /api/storefront; only a signed-in admin can change it (PUT /api/admin/storefront).
 * Until the admin saves for the first time, `sarees` is null and the page shows its built-in starter catalogue.
 *
 * The browser keeps no copy of it that anyone relies on: it is stored in the `storefront` table.
 */

export interface StorefrontDoc {
  sarees: any[];
  collections: string[];
}

const MAX_SAREES = 2000;
const MAX_STR = 2000;
// Real links or our own uploads, with no spaces, quotes, angle brackets or backslashes that could break out of an HTML attribute.
const URL_OK = /^(https?:\/\/|\/uploads\/)[^\s"'<>`\\]*$/;

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Photos must be real links or our own /uploads/ files. Pasted data: URLs and javascript: links are refused. */
export const okPhoto = (u: unknown): boolean => typeof u === 'string' && u.length < MAX_STR && (u === '' || URL_OK.test(u));

function deepLimits(v: any, depth = 0): string | null {
  if (depth > 6) return 'Data is nested too deeply.';
  if (typeof v === 'string') {
    if (v.length > MAX_STR) return 'A value is too long.';
    // Names and descriptions are plain text: pasted HTML is refused (the page also escapes everything it shows).
    if (v.includes('<') || v.includes('>')) return 'Text cannot contain the < or > characters.';
  }
  if (typeof v === 'string') return null;
  if (Array.isArray(v)) {
    if (v.length > 500) return 'A list is too long.';
    for (const x of v) { const e = deepLimits(x, depth + 1); if (e) return e; }
    return null;
  }
  if (isObj(v)) {
    for (const k of Object.keys(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return 'Invalid data.';
      const e = deepLimits(v[k], depth + 1);
      if (e) return e;
    }
  }
  return null;
}

export function validateStorefront(body: unknown): { ok: true; value: StorefrontDoc } | { ok: false; error: string } {
  if (!isObj(body) || !Array.isArray(body.sarees) || !Array.isArray(body.collections)) return { ok: false, error: 'Invalid data.' };
  const limit = deepLimits(body);
  if (limit) return { ok: false, error: limit };
  if (body.sarees.length > MAX_SAREES) return { ok: false, error: 'Too many designs.' };
  if (body.sarees.length < 1) return { ok: false, error: 'Keep at least one design in the catalogue.' };

  if (body.collections.length < 1 || body.collections.length > 50 || body.collections.some((c: any) => typeof c !== 'string' || !c.trim() || c.length > 100)) {
    return { ok: false, error: 'Collections must be 1 to 50 names of up to 100 characters.' };
  }

  const ids = new Set<string>();
  for (const s of body.sarees) {
    if (!isObj(s) || typeof s.id !== 'string' || !s.id || s.id.length > 80) return { ok: false, error: 'Every design needs an id.' };
    if (ids.has(s.id)) return { ok: false, error: `Duplicate design id: ${s.id}` };
    ids.add(s.id);
    if (typeof s.title !== 'string' || !s.title.trim() || s.title.length > 200) return { ok: false, error: 'Every design needs a name (max 200 characters).' };
    if (typeof s.price !== 'number' || !Number.isFinite(s.price) || s.price < 0 || s.price > 10_000_000) return { ok: false, error: `"${s.title}" has a bad price.` };
    for (const f of ['image', 'fallbackImage']) {
      if (s[f] !== undefined && !okPhoto(s[f])) return { ok: false, error: `Bad photo link on "${s.title}".` };
    }
    if (s.images !== undefined && (!Array.isArray(s.images) || s.images.length > 30 || !s.images.every(okPhoto))) return { ok: false, error: `Bad photo list on "${s.title}".` };
    if (s.swatches !== undefined) {
      if (!Array.isArray(s.swatches) || s.swatches.length > 30) return { ok: false, error: `Bad colour list on "${s.title}".` };
      for (const w of s.swatches) {
        if (!isObj(w) || typeof w.name !== 'string' || !w.name.trim() || w.name.length > 80) return { ok: false, error: `Every colour on "${s.title}" needs a name.` };
        if (w.hex !== undefined && !/^#[0-9a-fA-F]{6}$/.test(w.hex)) return { ok: false, error: `Bad colour code on "${s.title}".` };
        if (w.images !== undefined && (!Array.isArray(w.images) || w.images.length > 30 || !w.images.every(okPhoto))) return { ok: false, error: `Bad colour photos on "${s.title}".` };
      }
    }
  }
  return { ok: true, value: { sarees: body.sarees, collections: body.collections.map((c: string) => c.trim()) } };
}

/** Shapes a storefront document like the older catalogue so the audit trail can say what changed (price, stock...). */
export function auditShape(doc: StorefrontDoc | null) {
  return {
    categories: (doc?.collections || []).map((name) => ({ id: name, name })),
    sarees: (doc?.sarees || []).map((s) => ({ id: s.id, sku: s.sareeId || s.id, name: s.title, price: s.price, inStock: s.available !== false }))
  };
}

export function setupStorefront(app: Express, db: Db, requireAdmin: RequestHandler, audit: AuditLog = noopAudit) {
  const read = async (): Promise<(StorefrontDoc & { updatedAt: string }) | null> => {
    const rows = await db.q({ role: 'guest' }, 'SELECT payload, updated_at FROM storefront WHERE id = 1');
    return rows[0] ? { ...(rows[0].payload as StorefrontDoc), updatedAt: new Date(rows[0].updated_at).toISOString() } : null;
  };

  app.get('/api/storefront', asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const doc = await read();
    res.json({ sarees: doc?.sarees ?? null, collections: doc?.collections ?? null, updatedAt: doc?.updatedAt ?? null });
  }));

  app.put('/api/admin/storefront', requireAdmin, asyncRoute(async (req, res) => {
    const result = validateStorefront(req.body);
    if ('error' in result) return res.status(400).json({ error: result.error });
    const prior: { doc: StorefrontDoc | null } = { doc: null };
    try {
      await db.tx({ role: 'admin' }, async (c) => {
        const old = await c.query('SELECT payload FROM storefront WHERE id = 1 FOR UPDATE');
        prior.doc = (old.rows[0]?.payload as StorefrontDoc) ?? null;
        await c.query(
          `INSERT INTO storefront (id, payload, updated_at) VALUES (1, $1::jsonb, now())
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()`,
          [JSON.stringify(result.value)]
        );
      });
    } catch (error) {
      console.error('Storefront save failed:', error);
      return res.status(500).json({ error: 'Could not save the catalogue. Please try again.' });
    }
    const diff = diffCatalogue(auditShape(prior.doc), auditShape(result.value));
    audit.fromReq(req, { kind: 'admin', action: 'storefront.saved', details: { summary: diff.summary, changes: diff.changes } });
    res.json({ ok: true });
  }));
}
