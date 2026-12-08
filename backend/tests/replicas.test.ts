import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { setupAuth } from "../auth.js";
import { setupOrders } from "../orders.js";
import { setupSettings } from "../settings.js";
import { createAdminSessions, requireAdminFactory, adminGate } from "../adminAuth.js";
import { createAdminConfig } from "../adminConfig.js";
import { createCatalogue } from "../catalogue.js";
import { createAuditLog, pgAuditSink } from "../audit.js";
import { PgLimiter } from "../sharedLimiter.js";
import { sanitizeBody } from "../security.js";
import { generateSecret, base32Decode, hotp } from "../twofa.js";
import { createTestDb, dbTest, type TestDb } from "./helpers/testdb.js";

/**
 * A "replica" here is a completely separate Express app with its own limiter, caches and audit writer,
 * sharing nothing with the others except the database: exactly what two Container Apps replicas are.
 */
async function replica(td: TestDb, opts: { stock?: number } = {}) {
  const audit = createAuditLog(pgAuditSink(td.db), { stdout: false });
  const sessions = createAdminSessions(td.db);
  const requireAdmin = requireAdminFactory(sessions, audit);
  const limiter = new PgLimiter(td.db);
  const catalogue = createCatalogue(td.db, () => ({
    categories: [{ id: "c1", name: "Silk" }],
    sarees: [{ id: "s1", sku: "S1", name: "Test", price: 1000, inStock: true, stockQuantity: opts.stock ?? 3, mainImage: "x.jpg", colors: [] }]
  }));
  await catalogue.ensure();
  const app = express();
  app.use("/api/admin", adminGate(requireAdmin));
  app.use(express.json());
  app.use(sanitizeBody());
  app.post("/api/admin/login", async (_q, r) => r.json({ token: (await sessions.create("t")).token }));
  app.get("/api/admin/ping", (_q, r) => r.json({ ok: true }));
  const { userIdFromReq } = setupAuth(app, td.db, requireAdmin, audit, limiter);
  const { getSettings } = setupSettings(app, td.db, requireAdmin, audit, { cacheMs: 0 });
  setupOrders(app, td.db, requireAdmin, catalogue, userIdFromReq, getSettings, audit, limiter);
  const server = await new Promise<import("node:http").Server>((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, method = "GET", body?: unknown, token?: string) => {
    const r = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: r.status, body: await r.json().catch(() => ({})) as any };
  };
  return { call, audit, catalogue, sessions, limiter, close: async () => { await audit.flush(); await new Promise<void>((r) => server.close(() => r())); } };
}

const order = (qty = 1) => ({ customer: { name: "Asha", phone: "9876543210", address: "12 Temple Road, Salem" }, items: [{ id: "s1", quantity: qty }] });
const stockOf = async (td: TestDb) => Number((await td.owner.query("SELECT stock_quantity FROM saree_inventory WHERE id='s1'")).rows[0].stock_quantity);
const payloadStock = async (td: TestDb) => Number((await td.owner.query("SELECT payload->'sarees'->0->>'stockQuantity' AS s FROM store_state")).rows[0].s);

async function online(r: Awaited<ReturnType<typeof replica>>) {
  const token = (await r.call("/api/admin/login", "POST", {})).body.token;
  const s = (await r.call("/api/admin/settings", "GET", undefined, token)).body.settings;
  s.commerce.orderMode = "online";
  assert.equal((await r.call("/api/admin/settings", "PUT", s, token)).status, 200);
  return token as string;
}

dbTest("an admin who logs in on one replica is recognised by the others, and logout works everywhere", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    const token = (await a.call("/api/admin/login", "POST", {})).body.token;
    assert.equal((await b.call("/api/admin/ping", "GET", undefined, token)).status, 200);
    await b.sessions.revoke(token);
    assert.equal((await a.call("/api/admin/ping", "GET", undefined, token)).status, 401);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("a customer who signs in on one replica stays signed in on another", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    const reg = await a.call("/api/auth/register", "POST", { name: "Meena", phone: "9876543210", password: "password123" });
    assert.equal(reg.status, 200);
    assert.equal((await b.call("/api/me", "GET", undefined, reg.body.token)).body.user.name, "Meena");
    const login = await b.call("/api/auth/login", "POST", { phone: "9876543210", password: "password123" });
    assert.equal((await a.call("/api/me", "GET", undefined, login.body.token)).status, 200);
    await a.call("/api/auth/logout", "POST", {}, login.body.token);
    assert.equal((await b.call("/api/me", "GET", undefined, login.body.token)).status, 401);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("two sign-ups with the same phone at the same moment on different replicas: exactly one wins", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    const body = { name: "X", phone: "9123456789", password: "password123" };
    const rs = await Promise.all([a, b, a, b].map((r) => r.call("/api/auth/register", "POST", body)));
    assert.equal(rs.filter((r) => r.status === 200).length, 1);
    assert.equal(rs.filter((r) => r.status === 409).length, 3);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("login lockout is shared: failures spread across replicas still add up", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    await a.call("/api/auth/register", "POST", { name: "Z", phone: "9876543210", password: "password123" });
    const bad = { phone: "9876543210", password: "wrong-password" };
    for (const r of [a, b, a, b, a]) assert.equal((await r.call("/api/auth/login", "POST", bad)).status, 401);
    // a 6th attempt, on EITHER replica, is refused, and so is the right password
    assert.equal((await b.call("/api/auth/login", "POST", bad)).status, 429);
    assert.equal((await a.call("/api/auth/login", "POST", { phone: "9876543210", password: "password123" })).status, 429);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("the shared limiter is exact under concurrency (no replica can slip an extra request through)", async () => {
  const td = await createTestDb();
  try {
    const limiters = [new PgLimiter(td.db), new PgLimiter(td.db), new PgLimiter(td.db)];
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => limiters[i % 3].consume("k", 7, 60_000)));
    assert.equal(results.filter((refused) => !refused).length, 7);
  } finally { await td.dispose(); }
});

dbTest("OVERSELLING: 12 simultaneous orders for 3 pieces across two replicas sell exactly 3", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td, { stock: 3 }), await replica(td, { stock: 3 })];
  try {
    await online(a);
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).call("/api/orders", "POST", order(1))));
    assert.equal(rs.filter((r) => r.status === 200).length, 3, JSON.stringify(rs.map((r) => r.status)));
    assert.equal(rs.filter((r) => r.status === 409).length, 9);
    assert.equal(await stockOf(td), 0);
    assert.equal(await payloadStock(td), 0, "the catalogue document and the inventory table agree");
    assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM orders")).rows[0].n), 3);
    const nums = (await td.owner.query("SELECT number FROM orders ORDER BY number")).rows.map((r) => Number(r.number));
    assert.equal(new Set(nums).size, 3, "order numbers are unique");
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("the last piece goes to exactly one of two simultaneous buyers", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td, { stock: 1 }), await replica(td, { stock: 1 })];
  try {
    await online(a);
    const [r1, r2] = await Promise.all([a.call("/api/orders", "POST", order(1)), b.call("/api/orders", "POST", order(1))]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
    assert.equal(await stockOf(td), 0);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("a failed order leaves stock untouched (the whole sale is one transaction)", async () => {
  const td = await createTestDb();
  const a = await replica(td, { stock: 5 });
  try {
    await online(a);
    const bad = { ...order(2), items: [{ id: "s1", quantity: 2 }, { id: "nope", quantity: 1 }] };
    assert.equal((await a.call("/api/orders", "POST", bad)).status, 409);
    assert.equal(await stockOf(td), 5);
    assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM orders")).rows[0].n), 0);
  } finally { await a.close(); await td.dispose(); }
});

dbTest("cancelling and re-opening an order restores and re-takes stock, even while others are buying", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td, { stock: 4 }), await replica(td, { stock: 4 })];
  try {
    const token = await online(a);
    const placed = await a.call("/api/orders", "POST", order(2));
    assert.equal(placed.status, 200);
    assert.equal(await stockOf(td), 2);
    const id = (await td.owner.query("SELECT id FROM orders")).rows[0].id;
    assert.equal((await b.call(`/api/admin/orders/${id}`, "PUT", { status: "cancelled" }, token)).status, 200);
    assert.equal(await stockOf(td), 4);
    assert.equal((await a.call("/api/orders", "POST", order(3))).status, 200);          // 4 -> 1
    assert.equal((await b.call(`/api/admin/orders/${id}`, "PUT", { status: "new" }, token)).status, 409); // needs 2, only 1
    assert.equal(await stockOf(td), 1, "a refused re-open changes nothing");
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("a settings change on one replica reaches the others", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    const token = (await a.call("/api/admin/login", "POST", {})).body.token;
    const s = (await a.call("/api/admin/settings", "GET", undefined, token)).body.settings;
    s.contact.whatsappNumber = "919876543210";
    await a.call("/api/admin/settings", "PUT", s, token);
    assert.equal((await b.call("/api/settings")).body.settings.contact.whatsappNumber, "919876543210");
  } finally { await a.close(); await b.close(); await td.dispose(); }
});

dbTest("a one-time 2FA code used on one replica is refused on another, and backup codes work once", async () => {
  const td = await createTestDb();
  try {
    const A = createAdminConfig(td.db), B = createAdminConfig(td.db);
    const { secret } = (await A.beginSetup()) as { secret: string };
    const codeAt = (step: number) => hotp(base32Decode(secret), step);
    const step = Math.floor(Date.now() / 30000);
    const fin = await B.finishSetup(codeAt(step)); // setup begun on A, finished on B
    assert.ok("backupCodes" in fin);
    const next = codeAt(step + 1); // an adjacent, still-valid, unused step
    assert.equal(await A.checkSecondFactor(next), true);
    assert.equal(await B.checkSecondFactor(next), false, "replay on another replica is refused");
    assert.equal(await B.checkSecondFactor(codeAt(step)), false, "an earlier step cannot be used after a later one");
    const backup = (fin as { backupCodes: string[] }).backupCodes[0];
    const results = await Promise.all([A.checkSecondFactor(backup), B.checkSecondFactor(backup), A.checkSecondFactor(backup)]);
    assert.equal(results.filter(Boolean).length, 1, "a backup code can be spent once, even concurrently");
  } finally { await td.dispose(); }
});

dbTest("the 2FA login challenge is valid across replicas and dies after 5 wrong codes", async () => {
  const td = await createTestDb();
  try {
    const A = createAdminConfig(td.db), B = createAdminConfig(td.db);
    const ch = await A.newChallenge();
    assert.equal(await B.challengeValid(ch), true);
    for (let i = 0; i < 5; i++) await (i % 2 ? A : B).challengeFailed(ch);
    assert.equal(await A.challengeValid(ch), false);
    assert.equal(await A.challengeValid("0".repeat(48)), false);
  } finally { await td.dispose(); }
});

dbTest("each replica writes audit entries and the single chain stays valid", async () => {
  const td = await createTestDb();
  const [a, b] = [await replica(td), await replica(td)];
  try {
    await online(a);
    await Promise.all([a.call("/api/auth/register", "POST", { name: "Q", phone: "9876543210", password: "password123" }), b.call("/api/orders", "POST", order(1)), a.call("/api/admin/ping")]);
    await a.audit.flush(); await b.audit.flush();
    const v = await a.audit.verify();
    assert.equal(v.ok, true);
    assert.ok(v.entries >= 3);
  } finally { await a.close(); await b.close(); await td.dispose(); }
});
