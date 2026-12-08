import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool, PoolClient } from 'pg';

/**
 * Database access. Every query runs inside a transaction that first tells PostgreSQL who is asking
 * (app.role / app.user_id); the row-level security policies in migrations/003 decide what that caller
 * may see or change. A forgotten WHERE clause therefore cannot leak another customer's data.
 */
export type Role = 'system' | 'admin' | 'customer' | 'guest';
export interface Ctx {
  role: Role;
  userId?: string;
}

export async function setCtx(c: PoolClient, ctx: Ctx): Promise<void> {
  await c.query(`SELECT set_config('app.role', $1, true), set_config('app.user_id', $2, true)`, [ctx.role, ctx.userId || '']);
}

export class Db {
  constructor(public readonly pool: Pool) {}

  /** Runs `fn` in one transaction as `ctx`. Rolls back if it throws. */
  async tx<T>(ctx: Ctx, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      await setCtx(c, ctx);
      const out = await fn(c);
      await c.query('COMMIT');
      return out;
    } catch (error) {
      try { await c.query('ROLLBACK'); } catch { /* connection already gone */ }
      throw error;
    } finally {
      c.release();
    }
  }

  /** One statement, as `ctx`. */
  async q<R = any>(ctx: Ctx, text: string, params: unknown[] = []): Promise<R[]> {
    return this.tx(ctx, async (c) => (await c.query(text, params)).rows as R[]);
  }

  async close() {
    await this.pool.end();
  }
}

/* ------------------------------------------------------------------ migrations */

const here = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(here, 'migrations');
const LOCK_KEY = 727_001;

export function listMigrations(): { version: number; name: string; sql: string }[] {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}_.+\.sql$/.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => ({ version: Number(f.slice(0, 3)), name: f, sql: fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8') }));
}

/**
 * Applies pending migrations, once, even if several replicas start at the same moment (advisory lock).
 * When the schema is already current it does nothing, so the app can run as a role that cannot create
 * tables (see database/hardening.sql).
 */
export async function migrate(pool: Pool): Promise<{ applied: string[] }> {
  const all = listMigrations();
  const latest = all[all.length - 1]?.version ?? 0;

  const has = await pool.query(`SELECT to_regclass('schema_migrations') AS t`);
  if (has.rows[0].t) {
    const cur = await pool.query('SELECT coalesce(max(version), 0) AS v FROM schema_migrations');
    if (Number(cur.rows[0].v) >= latest) return { applied: [] };
  }

  const c = await pool.connect();
  const applied: string[] = [];
  try {
    await c.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT version FROM schema_migrations')).rows.map((r) => Number(r.version)));
    for (const m of all) {
      if (done.has(m.version)) continue;
      await c.query('BEGIN');
      try {
        await c.query(m.sql);
        await c.query('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [m.version, m.name]);
        await c.query('COMMIT');
        applied.push(m.name);
      } catch (error) {
        await c.query('ROLLBACK');
        throw new Error(`Migration ${m.name} failed: ${(error as Error).message}`);
      }
    }
  } finally {
    try { await c.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]); } catch { /* ignore */ }
    c.release();
  }
  return { applied };
}
