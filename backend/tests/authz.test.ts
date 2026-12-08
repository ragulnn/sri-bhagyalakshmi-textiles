import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { setupAuth } from "../auth.js";
import { setupOrders } from "../orders.js";
import { createAdminSessions, requireAdminFactory, adminGate } from "../adminAuth.js";
import { createAuditLog, pgAuditSink } from "../audit.js";
import { createCatalogue } from "../catalogue.js";
import { createTestDb, dbTest } from "./helpers/testdb.js";
import { requireRole, sanitizeBody, identityOf } from "../security.js";

/** Builds the same wiring server.ts uses: gate first, then parsers, then the modules. */
async function fixture(opts: { ttlMs?: number } = {}) {
  const td = await createTestDb();
  const audit = createAuditLog(pgAuditSink(td.db), { stdout: false });
  const sessions = createAdminSessions(td.db, opts.ttlMs);
  const requireAdmin = requireAdminFactory(sessions, audit);

  const app = express();
  app.use("/api/admin", adminGate(requireAdmin));
  app.use(express.json());
  app.use(sanitizeBody());

  // Open admin endpoints, as in server.ts.
  app.post("/api/admin/login", async (_req, res) => res.json({ token: (await sessions.create("test")).token }));
  app.post("/api/admin/logout", async (req, res) => {
    await sessions.revoke(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
    res.json({ ok: true });
  });
  // A route that FORGETS requireAdmin: the gate must still protect it.
  app.get("/api/admin/forgot-the-guard", (_req, res) => res.json({ secret: "admin-only data" }));
  app.get("/api/admin/whoami", requireAdmin, requireRole("admin"), (req, res) => res.json({ who: identityOf(req) }));
  app.get("/api/customer-only", (req, res, next) => next(), requireRole("customer"), (_req, res) => res.json({ ok: true }));

  const { userIdFromReq } = setupAuth(app, td.db, requireAdmin, audit);

  const store = {
    categories: [{ id: "c1", name: "Silk" }],
    sarees: [{ id: "s1", sku: "S1", name: "Test Saree", price: 1000, inStock: true, stockQuantity: 50, mainImage: "x.jpg", colors: [] }]
  };
  const settings: any = { commerce: { orderMode: "online", shippingFee: 100, freeShippingAbove: 100000, coupons: [] } };
  const catalogue = createCatalogue(td.db, () => JSON.parse(JSON.stringify(store)));
  await catalogue.ensure();
  setupOrders(app, td.db, requireAdmin, catalogue, userIdFromReq, async () => settings, audit);

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function request(route: string, method = "GET", body?: unknown, token?: string) {
    const r = await fetch(base + route, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) })
    });
    let json: any = null;
    try { json = await r.json(); } catch { /* no body */ }
    return { status: r.status, body: json };
  }
  const adminToken = async () => (await request("/api/admin/login", "POST", {})).body.token as string;
  const customer = async (phone: string) => {
    const r = await request("/api/auth/register", "POST", { name: "Cust " + phone, phone, password: "password123", address: "12 Silk Street" });
    assert.equal(r.status, 200);
    return { token: r.body.token as string, id: r.body.user.id as string };
  };
  const order = (token: string | undefined, phone: string) =>
    request("/api/orders", "POST", { customer: { name: "Buyer", phone, address: "12 Silk Street, Salem" }, items: [{ id: "s1", quantity: 1 }] }, token);

  const close = async () => {
    await audit.flush();
    await new Promise<void>((res, rej) => server.close((e) => (e ? rej(e) : res())));
    await td.dispose();
  };
  const auditEntries = async () => {
    await audit.flush();
    return (await td.owner.query("SELECT line FROM audit_log ORDER BY seq")).rows.map((r) => JSON.parse(r.line));
  };
  return { request, adminToken, customer, order, close, audit, sessions, td, auditEntries };
}

/* ---------------------------------------------------------------- admin gate */

dbTest("admin gate: a route that forgot requireAdmin is still closed to anonymous callers", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request("/api/admin/forgot-the-guard")).status, 401);
    const token = await f.adminToken();
    assert.equal((await f.request("/api/admin/forgot-the-guard", "GET", undefined, token)).status, 200);
  } finally { await f.close(); }
});

dbTest("admin gate: even admin routes that do not exist answer 401, not 404, to anonymous callers", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request("/api/admin/nothing-here")).status, 401);
  } finally { await f.close(); }
});

dbTest("admin gate: login and logout stay reachable without a session", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request("/api/admin/login", "POST", {})).status, 200);
    assert.equal((await f.request("/api/admin/logout", "POST", {})).status, 200);
  } finally { await f.close(); }
});

dbTest("a customer session can never open an admin API", async () => {
  const f = await fixture();
  try {
    const c = await f.customer("9876543210");
    for (const r of ["/api/admin/whoami", "/api/admin/orders", "/api/admin/customers", "/api/admin/forgot-the-guard"]) {
      assert.equal((await f.request(r, "GET", undefined, c.token)).status, 401, r);
    }
  } finally { await f.close(); }
});

dbTest("garbage, truncated and wrongly-formatted tokens are refused", async () => {
  const f = await fixture();
  try {
    for (const t of ["", "x", "Bearer", "0".repeat(64), "a".repeat(500), "null", "undefined"]) {
      assert.equal((await f.request("/api/admin/whoami", "GET", undefined, t)).status, 401, `token ${t.slice(0, 12)}`);
    }
  } finally { await f.close(); }
});

dbTest("admin token is identified as role admin, with a short id and never the token itself", async () => {
  const f = await fixture();
  try {
    const token = await f.adminToken();
    const r = await f.request("/api/admin/whoami", "GET", undefined, token);
    assert.equal(r.body.who.role, "admin");
    assert.equal(r.body.who.id.length, 12);
    assert.ok(!JSON.stringify(r.body).includes(token));
  } finally { await f.close(); }
});

dbTest("admin session ends at its deadline and after logout", async () => {
  const f = await fixture({ ttlMs: 80 });
  try {
    const t1 = await f.adminToken();
    assert.equal((await f.request("/api/admin/whoami", "GET", undefined, t1)).status, 200);
    await new Promise((r) => setTimeout(r, 120));
    assert.equal((await f.request("/api/admin/whoami", "GET", undefined, t1)).status, 401, "expired");
  } finally { await f.close(); }

  const g = await fixture();
  try {
    const t2 = await g.adminToken();
    await g.request("/api/admin/logout", "POST", {}, t2);
    assert.equal((await g.request("/api/admin/whoami", "GET", undefined, t2)).status, 401, "after logout");
  } finally { await g.close(); }
});

dbTest("the session table never holds a usable token (only hashes)", async () => {
  const td = await createTestDb();
  try {
    const sessions = createAdminSessions(td.db);
    const { token } = await sessions.create();
    // The only way to use a session is the original token; its stored hash is not accepted.
    assert.equal(await sessions.validate(require_sha(token)), null);
    assert.ok(await sessions.validate(token));
    const stored = (await td.owner.query("SELECT token_hash FROM admin_sessions")).rows.map((r) => r.token_hash);
    assert.ok(!stored.includes(token), "the raw token is never stored");
  } finally { await td.dispose(); }
});
import crypto from "node:crypto";
const require_sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

dbTest("requireRole refuses the wrong role with 403", async () => {
  const f = await fixture();
  try {
    const c = await f.customer("9876543210");
    // The customer-only route needs an identity; without a session there is none.
    assert.equal((await f.request("/api/customer-only", "GET", undefined, c.token)).status, 403);
  } finally { await f.close(); }
});

dbTest("failed admin access attempts are written to the audit log", async () => {
  const f = await fixture();
  try {
    await f.request("/api/admin/orders");
    const log = await f.auditEntries();
    assert.ok(log.some((e) => e.action === "admin.unauthorized" && e.outcome === "denied"));
  } finally { await f.close(); }
});

/* ---------------------------------------------------------------------- IDOR */

dbTest("IDOR: a customer sees only their own orders", async () => {
  const f = await fixture();
  try {
    const a = await f.customer("9876543210");
    const b = await f.customer("9123456780");
    assert.equal((await f.order(a.token, "9876543210")).status, 200);
    assert.equal((await f.order(a.token, "9876543210")).status, 200);
    assert.equal((await f.order(b.token, "9123456780")).status, 200);

    const mineA = await f.request("/api/me/orders", "GET", undefined, a.token);
    const mineB = await f.request("/api/me/orders", "GET", undefined, b.token);
    assert.equal(mineA.body.orders.length, 2);
    assert.equal(mineB.body.orders.length, 1);
    const numsA = new Set(mineA.body.orders.map((o: any) => o.number));
    assert.ok(mineB.body.orders.every((o: any) => !numsA.has(o.number)), "B must not see A's order numbers");
  } finally { await f.close(); }
});

dbTest("IDOR: the user id comes from the session, so a forged id in the URL or body changes nothing", async () => {
  const f = await fixture();
  try {
    const a = await f.customer("9876543210");
    const b = await f.customer("9123456780");
    await f.order(a.token, "9876543210");
    // Attempts to read A's orders as B by injecting ids anywhere a client could.
    const viaQuery = await f.request(`/api/me/orders?userId=${a.id}&uid=${a.id}`, "GET", undefined, b.token);
    assert.equal(viaQuery.body.orders.length, 0);
    const profile = await f.request(`/api/me?id=${a.id}`, "GET", undefined, b.token);
    assert.equal(profile.body.user.id, b.id);
    const edit = await f.request("/api/me", "PUT", { id: a.id, uid: a.id, name: "Hijack", email: "", address: "x" }, b.token);
    assert.equal(edit.status, 200);
    assert.equal((await f.request("/api/me", "GET", undefined, a.token)).body.user.name, "Cust 9876543210", "A's profile untouched");
  } finally { await f.close(); }
});

dbTest("IDOR: guests have no order history and orders cannot be read without a session", async () => {
  const f = await fixture();
  try {
    const a = await f.customer("9876543210");
    await f.order(a.token, "9876543210");
    assert.equal((await f.request("/api/me/orders")).status, 401);
    assert.equal((await f.request("/api/me/orders", "GET", undefined, "f".repeat(64))).status, 401);
  } finally { await f.close(); }
});

dbTest("customer data is never in a customer's own order list beyond what they need (no address/phone of others, no ids)", async () => {
  const f = await fixture();
  try {
    const a = await f.customer("9876543210");
    await f.order(a.token, "9876543210");
    const r = await f.request("/api/me/orders", "GET", undefined, a.token);
    const text = JSON.stringify(r.body);
    assert.ok(!text.includes("12 Silk Street"), "delivery address is not echoed back in the list");
    assert.ok(!/"userId"|"id":/.test(text), "internal ids are not exposed");
  } finally { await f.close(); }
});

dbTest("/api/me/* fails closed: any path under it needs a customer session", async () => {
  const f = await fixture();
  try {
    for (const p of ["/api/me", "/api/me/orders", "/api/me/favourites", "/api/me/anything-new"]) {
      assert.equal((await f.request(p)).status, 401, p);
    }
  } finally { await f.close(); }
});

/* ------------------------------------------------ prototype pollution / ids */

dbTest("admin customer routes reject __proto__ and malformed ids and cannot pollute Object.prototype", async () => {
  const f = await fixture();
  try {
    const token = await f.adminToken();
    for (const id of ["__proto__", "constructor", "prototype", "toString", "..%2F..%2Fetc", "x", "G".repeat(16), "a".repeat(17)]) {
      const reset = await f.request(`/api/admin/customers/${id}/password`, "POST", { password: "longenough1" }, token);
      assert.equal(reset.status, 404, `reset ${id}`);
      const del = await f.request(`/api/admin/customers/${id}`, "DELETE", undefined, token);
      assert.equal(del.status, 404, `delete ${id}`);
    }
    assert.equal(({} as any).pwHash, undefined, "Object.prototype must not be polluted");
    assert.equal(({} as any).pwSalt, undefined);
  } finally { await f.close(); }
});

dbTest("admin can reset and delete a real customer, and the customer's sessions die with it", async () => {
  const f = await fixture();
  try {
    const token = await f.adminToken();
    const c = await f.customer("9876543210");
    assert.equal((await f.request(`/api/admin/customers/${c.id}/password`, "POST", { password: "brand-new-pass" }, token)).status, 200);
    assert.equal((await f.request("/api/me", "GET", undefined, c.token)).status, 401, "old session revoked");
    assert.equal((await f.request(`/api/admin/customers/${c.id}`, "DELETE", undefined, token)).status, 200);
    const log = await f.auditEntries();
    const actions = log.map((e) => e.action);
    assert.ok(actions.includes("customer.password_reset") && actions.includes("customer.deleted"));
    // phone numbers in the audit log are masked
    assert.ok(!JSON.stringify(log).includes("9876543210"));
  } finally { await f.close(); }
});

dbTest("order status route rejects malformed order ids", async () => {
  const f = await fixture();
  try {
    const token = await f.adminToken();
    assert.equal((await f.request("/api/admin/orders/__proto__", "PUT", { status: "shipped" }, token)).status, 404);
    assert.equal((await f.request("/api/admin/orders/not-an-id", "PUT", { status: "shipped" }, token)).status, 404);
  } finally { await f.close(); }
});
