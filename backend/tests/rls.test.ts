import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTestDb, dbTest, type TestDb } from "./helpers/testdb.js";

/**
 * These tests talk to the database directly, bypassing every route and every WHERE clause the application
 * writes. They prove that PostgreSQL itself refuses to show or change what a caller must not touch.
 * They need a role that row-level security applies to; the helper provides one (see testdb.ts).
 */
const hex = () => crypto.randomBytes(8).toString("hex");
const A = hex(), B = hex();

async function seed(td: TestDb) {
  const sys = { role: "system" as const };
  for (const [id, phone] of [[A, "9000000001"], [B, "9000000002"]]) {
    await td.db.q(sys, "INSERT INTO users (id, name, phone, pw_salt, pw_hash) VALUES ($1, $2, $3, 's', 'h')", [id, "User " + id.slice(0, 4), phone]);
  }
  for (const [uid, n] of [[A, 2], [B, 1]] as const) {
    for (let i = 0; i < n; i++) {
      await td.db.q(sys, `INSERT INTO orders (id, status, customer, user_id, items, subtotal, discount, shipping, total) VALUES ($1,'new','{}',$2,'[]',1,0,0,1)`, [hex(), uid]);
    }
  }
  await td.db.q(sys, "INSERT INTO customer_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')", ["a".repeat(64), A]);
  await td.db.q(sys, "INSERT INTO enquiries (id, name, business, city, phone) VALUES ($1,'n','b','c','9000000003')", [hex()]);
  await td.db.q(sys, "INSERT INTO site_settings (id, data) VALUES (1, '{}')");
}

async function withRls(t: any, fn: (td: TestDb) => Promise<void>) {
  const td = await createTestDb();
  try {
    if (!td.rls) return t.skip("the test database user cannot create a non-superuser role, so row-level security is bypassed");
    await seed(td);
    await fn(td);
  } finally { await td.dispose(); }
}

dbTest("deny by default: a connection that never said who it is sees and changes nothing", async (t) => withRls(t, async (td) => {
  for (const table of ["users", "orders", "enquiries", "customer_sessions", "site_settings", "store_state", "audit_log"]) {
    assert.equal(Number((await td.db.pool.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n), 0, table);
  }
  await assert.rejects(() => td.db.pool.query("INSERT INTO enquiries (id, name, business, city, phone) VALUES ('" + hex() + "','n','b','c','1')"));
  assert.equal((await td.db.pool.query("DELETE FROM users")).rowCount, 0);
}));

dbTest("a forgotten WHERE clause cannot leak: SELECT * as customer A returns only A's orders and only A's row", async (t) => withRls(t, async (td) => {
  const orders = await td.db.q({ role: "customer", userId: A }, "SELECT user_id FROM orders");
  assert.equal(orders.length, 2);
  assert.ok(orders.every((o) => o.user_id === A));
  const users = await td.db.q({ role: "customer", userId: A }, "SELECT id FROM users");
  assert.deepEqual(users.map((u) => u.id), [A]);
  const b = await td.db.q({ role: "customer", userId: B }, "SELECT user_id FROM orders");
  assert.equal(b.length, 1);
}));

dbTest("a customer cannot change or delete another customer's data", async (t) => withRls(t, async (td) => {
  const ctx = { role: "customer" as const, userId: A };
  assert.equal((await td.db.tx(ctx, (c) => c.query("UPDATE users SET name = 'hijacked' WHERE id = $1", [B]))).rowCount, 0);
  assert.equal((await td.db.tx(ctx, (c) => c.query("DELETE FROM users WHERE id = $1", [B]))).rowCount, 0);
  assert.equal((await td.db.tx(ctx, (c) => c.query("UPDATE orders SET status = 'cancelled'"))).rowCount, 0, "customers can never edit orders");
  assert.equal((await td.db.tx(ctx, (c) => c.query("DELETE FROM orders"))).rowCount, 0);
  assert.equal((await td.db.tx(ctx, (c) => c.query("UPDATE users SET name = 'Mine' WHERE id = $1", [A]))).rowCount, 1, "but their own row is editable");
  // and they cannot reassign their own row to someone else
  await assert.rejects(() => td.db.tx(ctx, (c) => c.query("UPDATE users SET id = $2 WHERE id = $1", [A, hex()])));
  assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM users WHERE name = 'hijacked'")).rows[0].n), 0);
}));

dbTest("orders can only be placed as yourself: a guest has no user, a customer cannot name someone else", async (t) => withRls(t, async (td) => {
  const ins = (uid: string | null) => (c: any) => c.query(`INSERT INTO orders (id, status, customer, user_id, items, subtotal, discount, shipping, total) VALUES ($1,'new','{}',$2,'[]',1,0,0,1)`, [hex(), uid]);
  await td.db.tx({ role: "guest" }, ins(null));
  await assert.rejects(() => td.db.tx({ role: "guest" }, ins(A)), /row-level security/);
  await td.db.tx({ role: "customer", userId: A }, ins(A));
  await assert.rejects(() => td.db.tx({ role: "customer", userId: A }, ins(B)), /row-level security/);
  await assert.rejects(() => td.db.tx({ role: "customer", userId: A }, ins(null)), /row-level security/);
}));

dbTest("guests and customers cannot read enquiries, sessions, admin state, rate limits or the audit log", async (t) => withRls(t, async (td) => {
  await td.db.q({ role: "system" }, "INSERT INTO admin_config (id, data) VALUES (1, '{\"twofa\":{\"secret\":\"S\"}}')");
  for (const ctx of [{ role: "guest" as const }, { role: "customer" as const, userId: A }]) {
    for (const table of ["enquiries", "customer_sessions", "admin_config", "admin_sessions", "admin_challenges", "rate_hits", "webhook_events", "audit_log"]) {
      assert.equal((await td.db.q(ctx, `SELECT * FROM ${table}`)).length, 0, `${ctx.role} read ${table}`);
    }
  }
  assert.equal((await td.db.q({ role: "admin" }, "SELECT * FROM enquiries")).length, 1, "admin can read enquiries");
  // but anyone with a role can submit an enquiry
  await td.db.tx({ role: "guest" }, (c) => c.query("INSERT INTO enquiries (id, name, business, city, phone) VALUES ($1,'n','b','c','9')", [hex()]));
}));

dbTest("the catalogue and settings are readable by visitors but only writable by staff", async (t) => withRls(t, async (td) => {
  assert.equal((await td.db.q({ role: "guest" }, "SELECT * FROM site_settings")).length, 1);
  assert.equal((await td.db.tx({ role: "guest" }, (c) => c.query("UPDATE site_settings SET data = '{\"x\":1}'"))).rowCount, 0);
  assert.equal((await td.db.tx({ role: "customer", userId: A }, (c) => c.query("DELETE FROM saree_inventory"))).rowCount, 0);
  await assert.rejects(() => td.db.tx({ role: "guest" }, (c) => c.query("INSERT INTO saree_categories (id, name, category_json) VALUES ('x','x','{}')")), /row-level security/);
  assert.equal((await td.db.tx({ role: "admin" }, (c) => c.query("UPDATE site_settings SET data = '{\"x\":1}'"))).rowCount, 1);
}));

dbTest("a made-up role name gets nothing, and the role cannot be forged by a customer id", async (t) => withRls(t, async (td) => {
  assert.equal((await td.db.q({ role: "superadmin" as any }, "SELECT * FROM users")).length, 0);
  assert.equal((await td.db.q({ role: "customer", userId: "' OR 1=1 --" }, "SELECT * FROM users")).length, 0);
  assert.equal((await td.db.q({ role: "customer" }, "SELECT * FROM users")).length, 0, "customer role without an id sees nobody");
}));

dbTest("deleting a customer removes their sessions and keeps their orders (unlinked)", async (t) => withRls(t, async (td) => {
  assert.equal((await td.db.tx({ role: "admin" }, (c) => c.query("DELETE FROM users WHERE id = $1", [A]))).rowCount, 1);
  assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM customer_sessions")).rows[0].n), 0);
  const o = await td.owner.query("SELECT user_id FROM orders");
  assert.equal(o.rows.length, 3);
  assert.ok(o.rows.every((r) => r.user_id !== A));
}));
