/**
 * Applies pending database migrations. Run it as part of a release, with the database OWNER's credentials,
 * so the running app can use a restricted role that cannot change the schema:
 *
 *   MIGRATION_DATABASE_URL=postgres://owner:...@host/db node --import tsx scripts/migrate.ts
 */
import { Pool } from 'pg';
import { migrate } from '../db.js';

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('Set MIGRATION_DATABASE_URL (or DATABASE_URL).');
  process.exit(1);
}
const ssl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: true } : process.env.DATABASE_SSL === 'no-verify' ? { rejectUnauthorized: false } : undefined;
const pool = new Pool({ connectionString: url, ssl });
const { applied } = await migrate(pool);
await pool.end();
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
