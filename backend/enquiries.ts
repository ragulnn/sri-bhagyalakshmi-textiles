import { Express, Request, RequestHandler } from 'express';
import crypto from 'crypto';
import { normalizePhone } from './auth.js';
import type { SiteSettings } from './settings.js';
import { isId, asyncRoute } from './security.js';
import { PgLimiter, type Limiter } from './sharedLimiter.js';
import { noopAudit, type AuditLog } from './audit.js';
import type { Db } from './db.js';

export const ENQUIRY_STATUSES = ['new', 'contacted', 'closed'] as const;

const MAX_STORED = 10000;

const toEnquiry = (r: any) => ({
  id: r.id as string,
  number: Number(r.number),
  createdAt: new Date(r.created_at).toISOString(),
  status: r.status as string,
  name: r.name as string,
  business: r.business as string,
  city: r.city as string,
  phone: r.phone as string,
  category: r.category as string,
  quantity: r.quantity as string,
  note: r.note as string
});

/** Wholesale enquiries from the storefront form, kept so the owner can follow up from the admin portal. */
export function setupEnquiries(
  app: Express,
  db: Db,
  requireAdmin: RequestHandler,
  getSettings: () => Promise<SiteSettings>,
  audit: AuditLog = noopAudit,
  limiter: Limiter = new PgLimiter(db)
) {
  const HOUR = 60 * 60 * 1000;
  const str = (v: unknown, max: number): string | null =>
    v === undefined || v === null ? '' : typeof v === 'string' && v.trim().length <= max ? v.trim() : null;

  app.post('/api/enquiries', asyncRoute(async (req: Request, res) => {
    if (!(await getSettings()).sections.wholesale) {
      return res.status(404).json({ error: 'Wholesale enquiries are closed right now.' });
    }
    const ip = req.ip || 'x';
    if (await limiter.isLimited('enq:' + ip, 5, HOUR)) {
      return res.status(429).json({ error: 'Too many enquiries from this device. Please try again later.' });
    }
    const b = req.body || {};
    // Hidden field that real visitors never fill in; bots do. Pretend success and store nothing.
    if (typeof b.website === 'string' && b.website.trim() !== '') return res.json({ ok: true });

    const name = str(b.name, 100);
    const business = str(b.business, 150);
    const city = str(b.city, 100);
    const category = str(b.category, 80);
    const quantity = str(b.quantity, 40);
    const note = str(b.note, 1000);
    const phone = normalizePhone(b.phone);
    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!business) return res.status(400).json({ error: 'Please enter your shop or business name.' });
    if (!city) return res.status(400).json({ error: 'Please enter your city and state.' });
    if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    if (category === null || quantity === null || note === null) return res.status(400).json({ error: 'A value is too long.' });

    let number: number;
    try {
      number = await db.tx({ role: 'guest' }, async (c) => {
        const n = Number((await c.query(`SELECT nextval('enquiry_number_seq') AS n`)).rows[0].n);
        await c.query(
          `INSERT INTO enquiries (id, number, status, name, business, city, phone, category, quantity, note) VALUES ($1,$2,'new',$3,$4,$5,$6,$7,$8,$9)`,
          [crypto.randomBytes(8).toString('hex'), n, name, business, city, phone, category, quantity, note]
        );
        return n;
      });
    } catch (error) {
      console.error('Enquiry write failed:', error);
      return res.status(500).json({ error: 'Could not save your enquiry. Please message us on WhatsApp.' });
    }
    await limiter.hit('enq:' + ip, HOUR);
    // Bound storage so spam can never grow the table without limit.
    db.q({ role: 'system' }, 'DELETE FROM enquiries WHERE number <= $1', [number - MAX_STORED]).catch(() => {});
    res.json({ ok: true, number });
  }));

  app.get('/api/admin/enquiries', requireAdmin, asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const rows = await db.q({ role: 'admin' }, 'SELECT * FROM enquiries ORDER BY number DESC LIMIT 5000');
    res.json({ enquiries: rows.map(toEnquiry) });
  }));

  app.put('/api/admin/enquiries/:id', requireAdmin, asyncRoute(async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Enquiry not found.' });
    const status = req.body?.status;
    if (!ENQUIRY_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    const prev = await db.tx({ role: 'admin' }, async (c) => {
      const r = await c.query('SELECT number, status FROM enquiries WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!r.rows[0]) return null;
      await c.query('UPDATE enquiries SET status = $2 WHERE id = $1', [req.params.id, status]);
      return { number: Number(r.rows[0].number), status: r.rows[0].status as string };
    });
    if (!prev) return res.status(404).json({ error: 'Enquiry not found.' });
    audit.fromReq(req, { kind: 'admin', action: 'enquiry.status_changed', target: String(prev.number), details: { from: prev.status, to: status } });
    res.json({ ok: true });
  }));

  app.delete('/api/admin/enquiries/:id', requireAdmin, asyncRoute(async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Enquiry not found.' });
    const gone = await db.q({ role: 'admin' }, 'DELETE FROM enquiries WHERE id = $1 RETURNING number', [req.params.id]);
    if (!gone[0]) return res.status(404).json({ error: 'Enquiry not found.' });
    audit.fromReq(req, { kind: 'admin', action: 'enquiry.deleted', target: String(gone[0].number) });
    res.json({ ok: true });
  }));
}
