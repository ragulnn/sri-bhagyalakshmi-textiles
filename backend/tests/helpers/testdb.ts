import crypto from 'node:crypto';
import { test } from 'node:test';
import { Pool } from 'pg';
import { Db, migrate } from '../../db.js';

/**
 * Real-PostgreSQL test database. Each call creates a throw-away schema, applies the real migrations to it,
 * and (when the connecting user may create roles) runs the application as a NON-superuser role, because
 * superusers bypass row-level security and tests would otherwise pass without ever exercising it.
 *
 * Set TEST_DATABASE_URL (e.g. postgres://user:pass@127.0.0.1:5432/postgres) to run these tests.
 */
export const HAS_DB = !!process.env.TEST_DATABASE_URL;
export const SKIP_REASON = 'set TEST_DATABASE_URL to run database tests';

/** `test()` that is skipped (not failed) when no database is configured. */
export const dbTest = (name: string, fn: (t: any) => any) => test(name, { skip: HAS_DB ? false : SKIP_REASON }, fn);

const TESTER = 'textiles_rls_tester';

export interface TestDb {
  db: Db;
  /** a connection with owner privileges, for arranging or inspecting data around the app's own access */
  owner: Pool;
  schema: string;
  /** true when the app side runs as a role that row-level security applies to */
  rls: boolean;
  dispose(): Promise<void>;
}

export async function createTestDb(): Promise<TestDb> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error(SKIP_REASON);
  const schema = 't_' + crypto.randomBytes(6).toString('hex');
  const root = new Pool({ connectionString: url, max: 2 });
  await root.query(`CREATE SCHEMA ${schema}`);
  const options = `-c search_path=${schema}`;
  const owner = new Pool({ connectionString: url, options, max: 4 });
  await migrate(owner);

  let rls = false;
  try {
    await root.query(`DO $$ BEGIN CREATE ROLE ${TESTER} NOLOGIN NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $$`);
    await root.query(`GRANT USAGE ON SCHEMA ${schema} TO ${TESTER}`);
    await root.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO ${TESTER}`);
    await root.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA ${schema} TO ${TESTER}`);
    await root.query(`REVOKE TRUNCATE ON ALL TABLES IN SCHEMA ${schema} FROM ${TESTER}`);
    const who = await root.query('SELECT rolsuper, pg_has_role(current_user, $1, $2) AS member FROM pg_roles WHERE rolname = current_user', [TESTER, 'MEMBER']);
    if (who.rows[0].rolsuper || who.rows[0].member) rls = true;
  } catch {
    rls = false;
  }

  const appPool = new Pool({ connectionString: url, options, max: 8 });
  if (rls) appPool.on('connect', (c) => { c.query(`SET ROLE ${TESTER}`).catch(() => {}); });
  // `connect` handlers are not awaited by pg, so prime one connection per slot before first use.
  if (rls) {
    const warm = await Promise.all(Array.from({ length: 4 }, () => appPool.connect()));
    for (const c of warm) await c.query(`SET ROLE ${TESTER}`);
    warm.forEach((c) => c.release());
  }

  return {
    db: new Db(appPool),
    owner,
    schema,
    rls,
    async dispose() {
      await appPool.end().catch(() => {});
      await owner.end().catch(() => {});
      await root.query(`DROP SCHEMA ${schema} CASCADE`).catch(() => {});
      await root.end().catch(() => {});
    }
  };
}
