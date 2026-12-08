/**
 * Checks the audit log's hash chain (stored in PostgreSQL) and reports the first entry that was altered,
 * removed or reordered.
 *
 *   DATABASE_URL=... node --import tsx scripts/verify-audit.ts
 *   (set AUDIT_HMAC_KEY too when the log is keyed)
 *
 * Exit code 0 = intact, 1 = tampered or unreadable.
 */
import { Pool } from 'pg';
import { Db } from '../db.js';
import { createAuditLog, pgAuditSink } from '../audit.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL.');
  process.exit(1);
}
const ssl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: true } : process.env.DATABASE_SSL === 'no-verify' ? { rejectUnauthorized: false } : undefined;
const pool = new Pool({ connectionString: url, ssl });
const result = await createAuditLog(pgAuditSink(new Db(pool)), { hmacKey: process.env.AUDIT_HMAC_KEY, stdout: false }).verify();
await pool.end();

if (result.ok) {
  console.log(`OK: ${result.entries} audit entries, chain intact`);
  process.exit(0);
}
console.error(`TAMPERED: ${result.error} (entry ${result.line}, ${result.entries} entries verified before that point)`);
process.exit(1);
