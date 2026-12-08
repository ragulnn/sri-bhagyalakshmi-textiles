import fs from 'fs';
import type { PoolClient } from 'pg';
import type { Db, Ctx } from './db.js';

export type AnyObj = Record<string, any>;
export interface Store {
  categories: AnyObj[];
  sarees: AnyObj[];
}

/* ------------------------------------------------------------------ validation */
export const okUrl = (u: unknown) =>
  typeof u === 'string' && (u === '' || /^(https?:\/\/|\/uploads\/)/.test(u)) && u.length < 2000;

export function tooBig(v: any, depth = 0): boolean {
  if (depth > 6) return true;
  if (typeof v === 'string') return v.length > 2000;
  if (Array.isArray(v)) return v.length > 5000 || v.some((x) => tooBig(x, depth + 1));
  if (v && typeof v === 'object') return Object.values(v).some((x) => tooBig(x, depth + 1));
  return false;
}

export function validate(body: any): Store | string {
  if (tooBig(body)) return 'A value is too long.';
  if (!body || !Array.isArray(body.categories) || !Array.isArray(body.sarees)) return 'Invalid data.';
  if (body.categories.length > 200 || body.sarees.length > 5000) return 'Too many items.';

  const catIds = new Set<string>();
  for (const c of body.categories) {
    if (!c || typeof c.id !== 'string' || !c.id || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 100) {
      return 'Every category needs an id and a name (max 100 characters).';
    }
    if (catIds.has(c.id)) return `Duplicate category id: ${c.id}`;
    catIds.add(c.id);
    if (!okUrl(c.heroImage)) return `Bad image link on category "${c.name}".`;
  }

  const ids = new Set<string>();
  const skus = new Set<string>();
  for (const s of body.sarees) {
    if (!s || typeof s.id !== 'string' || typeof s.sku !== 'string' || !s.sku.trim()) return 'Every saree needs a code.';
    if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 200 || s.sku.length > 60) return `Saree ${s.sku} needs a name (max 200 characters) and a code (max 60).`;
    if (typeof s.price !== 'number' || !Number.isFinite(s.price) || s.price < 0) return `Saree ${s.sku} has a bad price.`;
    if (s.stockQuantity !== undefined && (!Number.isInteger(s.stockQuantity) || s.stockQuantity < 0 || s.stockQuantity > 1000000)) return `Saree ${s.sku} stock must be a whole number from 0 to 1,000,000.`;
    if (s.stockQuantity !== undefined) s.inStock = s.stockQuantity > 0;
    if (!catIds.has(s.categoryId)) return `Saree ${s.sku} is in a category that does not exist.`;
    if (ids.has(s.id)) return `Duplicate saree id: ${s.id}`;
    const key = s.sku.trim().toLowerCase();
    if (skus.has(key)) return `Duplicate saree code: ${s.sku}`;
    ids.add(s.id);
    skus.add(key);
    if (!okUrl(s.mainImage) || !okUrl(s.fullSareeLayImage)) return `Bad image link on ${s.sku}.`;
    if (s.colors !== undefined) {
      if (!Array.isArray(s.colors) || s.colors.length > 30) return `Bad colour list on ${s.sku}.`;
      for (const c of s.colors) {
        if (!c || typeof c.id !== 'string' || !c.id || typeof c.name !== 'string' || !c.name.trim()) return `Every colour on ${s.sku} needs a name.`;
        if (!/^#[0-9a-fA-F]{6}$/.test(c.hex)) return `Bad colour code on ${s.sku}.`;
        if (!okUrl(c.image ?? '') || !okUrl(c.fullImage ?? '')) return `Bad colour photo on ${s.sku}.`;
      }
    }
    if (!Array.isArray(s.galleryImages) || s.galleryImages.length > 30) return `Bad photo list on ${s.sku}.`;
    for (const g of s.galleryImages) if (!okUrl(g?.url)) return `Bad photo link on ${s.sku}.`;
  }
  return { categories: body.categories, sarees: body.sarees };
}


/* --------------------------------------------------------------------- storage */

function normalize(store: Store): Store {
  return {
    categories: store.categories,
    sarees: store.sarees.map((s) => ({
      ...s,
      stockQuantity: Number.isInteger(s.stockQuantity) ? Math.max(0, s.stockQuantity) : undefined,
      inStock: Number.isInteger(s.stockQuantity) ? s.stockQuantity > 0 : s.inStock
    }))
  };
}

/**
 * The catalogue. Anything that changes stock does so under `lock()`, which holds a row lock on
 * store_state for the rest of the transaction. Two replicas selling the last piece at the same moment
 * are therefore serialised: one succeeds, the other sees the new stock level and is refused.
 */
export function createCatalogue(db: Db, seed: () => Store, legacyFile?: string) {
  const SYS: Ctx = { role: 'system' };
  const GUEST: Ctx = Object.freeze({ role: 'guest' as const });

  /** Writes the whole catalogue using the caller's transaction. */
  async function save(c: PoolClient, store: Store): Promise<Store> {
    const n = normalize(store);
    await c.query(
      `INSERT INTO store_state (id, payload, updated_at) VALUES (1, $1::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(n)]
    );
    await c.query('DELETE FROM saree_inventory');
    await c.query('DELETE FROM saree_categories');
    for (const category of n.categories) {
      await c.query('INSERT INTO saree_categories (id, name, category_json) VALUES ($1, $2, $3::jsonb)', [category.id, category.name, JSON.stringify(category)]);
    }
    for (const s of n.sarees) {
      await c.query(
        'INSERT INTO saree_inventory (id, sku, name, stock_quantity, main_image, product_json) VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
        [s.id, s.sku, s.name, Number.isInteger(s.stockQuantity) ? s.stockQuantity : 0, s.mainImage || '', JSON.stringify(s)]
      );
    }
    return n;
  }

  /**
   * Persists a stock change for specific products only (used while a sale or a cancellation holds the lock),
   * instead of rewriting the entire catalogue.
   */
  async function saveStock(c: PoolClient, store: Store, ids: string[]): Promise<void> {
    await c.query('UPDATE store_state SET payload = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = 1', [JSON.stringify(store)]);
    for (const id of ids) {
      const s = store.sarees.find((x) => x.id === id);
      if (!s) continue;
      await c.query('UPDATE saree_inventory SET stock_quantity = $2, product_json = $3::jsonb WHERE id = $1', [id, Number.isInteger(s.stockQuantity) ? s.stockQuantity : 0, JSON.stringify(s)]);
    }
  }

  /** Reads the catalogue and locks it until the transaction ends. Seeds it on first use. */
  async function lock(c: PoolClient): Promise<Store> {
    const r = await c.query('SELECT payload FROM store_state WHERE id = 1 FOR UPDATE');
    if (r.rows[0]?.payload) return r.rows[0].payload as Store;
    let initial: Store | null = null;
    if (legacyFile) {
      try {
        const legacy = JSON.parse(fs.readFileSync(legacyFile, 'utf8')) as Store; // previous JSON-backed version
        if (Array.isArray(legacy.categories) && Array.isArray(legacy.sarees)) initial = legacy;
      } catch { /* first launch */ }
    }
    return save(c, initial || seed());
  }

  return {
    save,
    saveStock,
    lock,
    /** Makes sure the catalogue exists (called once at startup). */
    async ensure() {
      await db.tx(SYS, (c) => lock(c));
    },
    async read(ctx: Ctx = GUEST): Promise<Store> {
      const rows = await db.q(ctx, 'SELECT payload FROM store_state WHERE id = 1');
      if (rows[0]?.payload) return rows[0].payload as Store;
      return db.tx(SYS, (c) => lock(c));
    },
    /** Replaces the whole catalogue (admin editor). */
    async write(store: Store, ctx: Ctx = SYS): Promise<void> {
      await db.tx(ctx, async (c) => {
        await lock(c);
        await save(c, store);
      });
    },
    /** Like write(), but also returns the catalogue that was replaced, for the audit trail. */
    async replace(store: Store, ctx: Ctx = SYS): Promise<Store> {
      return db.tx(ctx, async (c) => {
        const before = await lock(c);
        await save(c, store);
        return before;
      });
    }
  };
}
export type Catalogue = ReturnType<typeof createCatalogue>;
