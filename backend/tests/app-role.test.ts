import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { dbTest, createTestDb } from './helpers/testdb.js';

/**
 * Migration 005: when the restricted login `textiles_app` exists, a fresh database is locked down from the first
 * start (the audit log is append-only for it, it cannot change schema_migrations, and later tables are granted).
 */
dbTest('migration 005 gives textiles_app least privilege, with an append-only audit log', async () => {
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  try {
    await root.query(`DO $$ BEGIN CREATE ROLE textiles_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $$`);
  } catch {
    await root.end();
    return; // the connecting user may not create roles: nothing to verify here
  }
  const t = await createTestDb(); // applies the real migrations, including 005, to a throw-away schema
  try {
    const has = async (table: string, priv: string) =>
      (await root.query('SELECT has_table_privilege($1, $2, $3) AS ok', ['textiles_app', `${t.schema}.${table}`, priv])).rows[0].ok as boolean;

    for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) assert.equal(await has('users', p), true, `users ${p}`);
    assert.equal(await has('audit_log', 'SELECT'), true);
    assert.equal(await has('audit_log', 'INSERT'), true);
    for (const p of ['UPDATE', 'DELETE', 'TRUNCATE']) assert.equal(await has('audit_log', p), false, `audit_log must refuse ${p}`);
    assert.equal(await has('schema_migrations', 'SELECT'), true);
    for (const p of ['INSERT', 'UPDATE', 'DELETE']) assert.equal(await has('schema_migrations', p), false, `schema_migrations must refuse ${p}`);

    // a table created later by the owner is granted automatically (default privileges)
    await t.owner.query('CREATE TABLE later_table (id int)');
    assert.equal(await has('later_table', 'INSERT'), true);
  } finally {
    await t.dispose();
    await root.end();
  }
});
