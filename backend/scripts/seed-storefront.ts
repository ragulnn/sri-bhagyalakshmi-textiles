/**
 * Puts the storefront's starter catalogue (designs + collections) into PostgreSQL, so the `storefront`
 * table is filled from day one instead of waiting for the admin's first save.
 *
 * Safe to re-run: it inserts only when the table is empty and never overwrites what the admin saved.
 * Pass --force to replace the stored catalogue with the starter one.
 *
 *   DATABASE_URL=postgres://... npm run seed:storefront
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import { Db } from '../db.js';
import { validateStorefront } from '../storefront.js';

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL (or MIGRATION_DATABASE_URL).');
  process.exit(1);
}
const force = process.argv.includes('--force');
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'storefront.seed.json');
const checked = validateStorefront(JSON.parse(fs.readFileSync(file, 'utf8')));
if ('error' in checked) {
  console.error('Seed file is invalid:', checked.error);
  process.exit(1);
}

const ssl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: true } : process.env.DATABASE_SSL === 'no-verify' ? { rejectUnauthorized: false } : undefined;
const db = new Db(new Pool({ connectionString: url, ssl }));
try {
  const done = await db.tx({ role: 'system' }, async (c) => {
    const have = Number((await c.query('SELECT count(*) AS n FROM storefront')).rows[0].n) > 0;
    if (have && !force) return false;
    await c.query(
      `INSERT INTO storefront (id, payload, updated_at) VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()`,
      [JSON.stringify(checked.value)]
    );
    return true;
  });
  console.log(done ? `Seeded ${checked.value.sarees.length} designs and ${checked.value.collections.length} collections.` : 'Catalogue already in the database; nothing changed (use --force to replace).');
} finally {
  await db.close();
}
