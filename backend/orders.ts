import { Express, Request, Response, RequestHandler } from 'express';
import crypto from 'crypto';
import { normalizePhone } from './auth.js';
import type { SiteSettings } from './settings.js';
import { isId, clientInfo, asyncRoute } from './security.js';
import { PgLimiter, type Limiter } from './sharedLimiter.js';
import { noopAudit, type AuditLog } from './audit.js';
import { setCtx, type Db } from './db.js';
import type { Catalogue } from './catalogue.js';

export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const;
type Status = (typeof ORDER_STATUSES)[number];

interface OrderItem {
  sareeId: string;
  sku: string;
  name: string;
  colour: string;
  price: number;
  quantity: number;
  image: string;
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const toOrder = (r: any) => ({
  id: r.id as string,
  number: Number(r.number),
  createdAt: new Date(r.created_at).toISOString(),
  status: r.status as Status,
  customer: r.customer as { name: string; phone: string; address: string },
  userId: (r.user_id ?? null) as string | null,
  items: r.items as OrderItem[],
  coupon: r.coupon as string,
  discountPercent: Number(r.discount_percent),
  subtotal: Number(r.subtotal),
  discount: Number(r.discount),
  shipping: Number(r.shipping),
  total: Number(r.total)
});

export function setupOrders(
  app: Express,
  db: Db,
  requireAdmin: RequestHandler,
  catalogue: Catalogue,
  userIdFromReq: (req: Request) => Promise<string | null>,
  getSettings: () => Promise<SiteSettings>,
  audit: AuditLog = noopAudit,
  limiter: Limiter = new PgLimiter(db)
) {
  const HOUR = 60 * 60 * 1000;
  const shippingFor = (s: SiteSettings, subtotal: number) => (subtotal >= s.commerce.freeShippingAbove ? 0 : s.commerce.shippingFee);

  const str = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.trim().length <= max ? v.trim() : null;

  /* ---- coupon check (the discount itself is always recalculated when the order is placed) ---- */
  app.post('/api/coupon', asyncRoute(async (req, res) => {
    const settings = await getSettings();
    // Coupons work for WhatsApp bags and online orders, but not while the shop is browse-only.
    if (settings.commerce.orderMode === 'browse') return res.status(503).json({ error: 'Online ordering is temporarily unavailable.' });
    const COUPONS = Object.fromEntries(settings.commerce.coupons.map((c) => [c.code, c.percent]));
    const ip = req.ip || 'x';
    if (await limiter.isLimited('coupon:' + ip, 15, 10 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const percent = COUPONS[code];
    if (!percent) {
      await limiter.hit('coupon:' + ip, 10 * 60 * 1000);
      return res.status(404).json({ error: 'Invalid coupon code.' });
    }
    res.json({ percent });
  }));

  /* ---- place an order ---- */
  app.post('/api/orders', asyncRoute(async (req: Request, res: Response) => {
    const settings = await getSettings();
    if (settings.commerce.orderMode !== 'online') return res.status(503).json({ error: 'Online ordering is temporarily unavailable.' });
    const COUPONS = Object.fromEntries(settings.commerce.coupons.map((c) => [c.code, c.percent])) as Record<string, number>;
    const ip = req.ip || 'x';
    if (await limiter.isLimited('order:' + ip, 10, HOUR)) {
      return res.status(429).json({ error: 'Too many orders from this device. Please try again later.' });
    }

    const b = req.body || {};
    const name = str(b.customer?.name, 100);
    const phone = normalizePhone(b.customer?.phone);
    const address = str(b.customer?.address, 500);
    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    if (!address || address.length < 5) return res.status(400).json({ error: 'Please enter your delivery address.' });

    if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > 30) {
      return res.status(400).json({ error: 'Your bag is empty.' });
    }
    for (const raw of b.items) {
      const qty = raw?.quantity;
      if (typeof raw?.id !== 'string' || !Number.isInteger(qty) || qty < 1 || qty > 20) {
        return res.status(400).json({ error: 'Invalid item in your bag.' });
      }
    }
    let coupon = '';
    let percent = 0;
    if (typeof b.coupon === 'string' && b.coupon.trim()) {
      const code = b.coupon.trim().toUpperCase();
      if (!COUPONS[code]) return res.status(400).json({ error: 'Invalid coupon code.' });
      coupon = code;
      percent = COUPONS[code];
    }

    const uid = await userIdFromReq(req);
    let placed: { number: number; total: number; subtotal: number; discount: number; shipping: number; itemCount: number };
    try {
      placed = await db.tx({ role: 'system' }, async (c) => {
        // Everything below happens while this transaction holds the catalogue lock, so stock is checked and
        // decremented atomically even with many replicas selling at once. Prices come from the locked
        // catalogue, never from the browser.
        const store = await catalogue.lock(c);
        const items: OrderItem[] = [];
        for (const raw of b.items) {
          const qty = raw.quantity as number;
          const [sareeId, colorId] = (raw.id as string).split('::');
          const saree = store.sarees.find((s) => s.id === sareeId);
          if (!saree) throw new HttpError(409, 'An item in your bag is no longer available. Please remove it.');
          if (!saree.inStock || (typeof saree.stockQuantity === 'number' && saree.stockQuantity <= 0)) throw new HttpError(409, `${saree.sku} is sold out. Please remove it from your bag.`);

          let colour = '';
          let image = saree.mainImage as string;
          if (colorId) {
            const col = Array.isArray(saree.colors) ? saree.colors.find((x: any) => x.id === colorId) : null;
            if (col) {
              colour = col.name;
              image = col.image || image;
            } else if (colorId === 'default' && saree.colorName) {
              colour = saree.colorName;
            } else {
              throw new HttpError(409, `A colour of ${saree.sku} is no longer available. Please remove it.`);
            }
          }
          const existing = items.find((i) => i.sareeId === saree.id && i.colour === colour);
          if (existing) existing.quantity += qty;
          else items.push({ sareeId: saree.id, sku: saree.sku, name: saree.name, colour, price: saree.price, quantity: qty, image });
        }
        if (items.some((i) => i.quantity > 20)) throw new HttpError(400, 'Quantity too high.');

        // Legacy items without stockQuantity stay compatible until an opening count is entered in the admin portal.
        const tracked = new Map<string, number>();
        for (const item of items) {
          const saree = store.sarees.find((s) => s.id === item.sareeId)!;
          if (typeof saree.stockQuantity === 'number') tracked.set(item.sareeId, (tracked.get(item.sareeId) || 0) + item.quantity);
        }
        for (const [id, quantity] of tracked) {
          const saree = store.sarees.find((s) => s.id === id)!;
          if (quantity > saree.stockQuantity) throw new HttpError(409, `Only ${saree.stockQuantity} piece(s) of ${saree.sku} remain. Please update your bag.`);
        }

        const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
        const discount = Math.round((subtotal * percent) / 100);
        const shipping = shippingFor(settings, subtotal);
        const total = subtotal - discount + shipping;

        if (tracked.size) {
          for (const [id, quantity] of tracked) {
            const saree = store.sarees.find((s) => s.id === id)!;
            saree.stockQuantity -= quantity;
            saree.inStock = saree.stockQuantity > 0;
          }
          await catalogue.saveStock(c, store, [...tracked.keys()]);
        }

        // From here on the database sees the real caller, so row-level security checks that an order can
        // only be placed as a guest or as the signed-in customer themselves.
        await setCtx(c, uid ? { role: 'customer', userId: uid } : { role: 'guest' });
        const number = Number((await c.query(`SELECT nextval('order_number_seq') AS n`)).rows[0].n);
        await c.query(
          `INSERT INTO orders (id, number, status, customer, user_id, items, coupon, discount_percent, subtotal, discount, shipping, total)
           VALUES ($1, $2, 'new', $3::jsonb, $4, $5::jsonb, $6, $7, $8, $9, $10, $11)`,
          [crypto.randomBytes(8).toString('hex'), number, JSON.stringify({ name, phone, address }), uid, JSON.stringify(items), coupon, percent, subtotal, discount, shipping, total]
        );
        return { number, total, subtotal, discount, shipping, itemCount: items.length };
      });
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
    await limiter.hit('order:' + ip, HOUR); // only orders that were really placed count toward the limit
    audit.record({ kind: 'customer', action: 'order.placed', actor: uid ? { role: 'customer', id: uid } : { role: 'guest' }, target: String(placed.number), details: { total: placed.total, items: placed.itemCount }, ...clientInfo(req) });
    res.json({ order: { number: placed.number, total: placed.total, subtotal: placed.subtotal, discount: placed.discount, shipping: placed.shipping, status: 'new' } });
  }));

  /* ---- customer: own orders ---- */
  app.get('/api/me/orders', asyncRoute(async (req, res) => {
    const uid = await userIdFromReq(req);
    if (!uid) return res.status(401).json({ error: 'Please log in.' });
    res.set('Cache-Control', 'no-store');
    // The WHERE clause is belt; the database's row-level security is braces.
    const rows = await db.q({ role: 'customer', userId: uid }, 'SELECT * FROM orders WHERE user_id = $1 ORDER BY number DESC LIMIT 50', [uid]);
    res.json({
      orders: rows.map(toOrder).map((o) => ({ number: o.number, createdAt: o.createdAt, status: o.status, total: o.total, items: o.items.map((i) => ({ sku: i.sku, name: i.name, colour: i.colour, quantity: i.quantity })) }))
    });
  }));

  /* ---- admin ---- */
  app.get('/api/admin/orders', requireAdmin, asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const rows = await db.q({ role: 'admin' }, 'SELECT * FROM orders ORDER BY number DESC LIMIT 5000');
    res.json({ orders: rows.map(toOrder) });
  }));

  app.put('/api/admin/orders/:id', requireAdmin, asyncRoute(async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Order not found.' });
    const status = req.body?.status;
    if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    let outcome: { number: number; previous: Status; restocked: boolean };
    try {
      outcome = await db.tx({ role: 'admin' }, async (c) => {
        const r = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!r.rows[0]) throw new HttpError(404, 'Order not found.');
        const o = toOrder(r.rows[0]);
        let restocked = false;
        if (o.status !== status && (status === 'cancelled' || o.status === 'cancelled')) {
          const store = await catalogue.lock(c);
          const touched: string[] = [];
          for (const item of o.items) {
            const saree = store.sarees.find((s: any) => s.id === item.sareeId);
            if (!saree || typeof saree.stockQuantity !== 'number') continue;
            if (status === 'cancelled') {
              saree.stockQuantity += item.quantity;
              saree.inStock = true;
            } else {
              if (saree.stockQuantity < item.quantity) throw new HttpError(409, `Cannot reopen this order: not enough stock remains for ${saree.sku}.`);
              saree.stockQuantity -= item.quantity;
              saree.inStock = saree.stockQuantity > 0;
            }
            touched.push(saree.id);
          }
          if (touched.length) await catalogue.saveStock(c, store, touched);
          restocked = touched.length > 0;
        }
        await c.query('UPDATE orders SET status = $2 WHERE id = $1', [o.id, status]);
        return { number: o.number, previous: o.status, restocked };
      });
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
    if (outcome.previous !== status) {
      audit.fromReq(req, { kind: 'admin', action: 'order.status_changed', target: String(outcome.number), details: { from: outcome.previous, to: status, restocked: outcome.restocked } });
    }
    res.json({ ok: true });
  }));
}
