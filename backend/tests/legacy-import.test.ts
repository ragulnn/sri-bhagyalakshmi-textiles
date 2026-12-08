import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { importLegacyJson } from "../legacyImport.js";
import { setupAuth } from "../auth.js";
import { createAdminConfig } from "../adminConfig.js";
import { defaultSettings } from "../settings.js";
import { createTestDb, dbTest } from "./helpers/testdb.js";

const hex = () => crypto.randomBytes(8).toString("hex");
const salt = crypto.randomBytes(16);
const pwHash = crypto.scryptSync("old-password-1", salt, 64).toString("hex"); // same parameters the previous version used

function legacyDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "legacy-"));
  const uid = hex(), tokenHash = crypto.createHash("sha256").update("old-session-token").digest("hex");
  const w = (f: string, v: unknown) => fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  w("users.json", {
    users: { [uid]: { id: uid, name: "Old Customer", phone: "9876543210", email: "o@x.in", address: "1 Old Street", pwSalt: salt.toString("hex"), pwHash, favourites: ["s1"], createdAt: "2024-01-02T03:04:05.000Z" },
             bad: { id: "not-an-id", phone: "1" } },
    sessions: { [tokenHash]: { uid, exp: Date.now() + 86_400_000 }, [crypto.createHash("sha256").update("expired").digest("hex")]: { uid, exp: Date.now() - 1000 } }
  });
  w("orders.json", [
    { id: hex(), number: 1001, createdAt: "2024-02-01T00:00:00.000Z", status: "delivered", customer: { name: "Old Customer", phone: "9876543210", address: "1 Old Street" }, userId: uid, items: [{ sareeId: "s1", sku: "S1", name: "n", colour: "", price: 1000, quantity: 1, image: "" }], coupon: "", discountPercent: 0, subtotal: 1000, discount: 0, shipping: 100, total: 1100 },
    { id: hex(), number: 1007, createdAt: "2024-03-01T00:00:00.000Z", status: "new", customer: { name: "Guest", phone: "9123456789", address: "2 Road" }, userId: "deleted-user-id", items: [], coupon: "", discountPercent: 0, subtotal: 1, discount: 0, shipping: 0, total: 1 },
    { id: "bogus", number: 5 }
  ]);
  w("enquiries.json", [{ id: hex(), number: 41, createdAt: "2024-04-01T00:00:00.000Z", status: "contacted", name: "Ravi", business: "Ravi Silks", city: "Madurai", phone: "9876500000", category: "", quantity: "", note: "hi" }]);
  const settings = defaultSettings(); settings.contact.whatsappNumber = "919000000000";
  w("site-settings.json", settings);
  w("admin.json", { twofa: { secret: "JBSWY3DPEHPK3PXP", enabled: true, lastStep: 5, backup: ["x"] } });
  return { dir, uid };
}

dbTest("existing JSON data is imported once, intact, and an imported customer can still log in", async () => {
  const td = await createTestDb();
  const { dir, uid } = legacyDir();
  try {
    const r = await importLegacyJson(td.db, dir);
    assert.deepEqual(r, { users: 1, sessions: 1, orders: 2, enquiries: 1, settings: 1, admin2fa: 1, skipped: 2 });

    // files are set aside so nothing sensitive stays in plain JSON
    assert.ok(!fs.existsSync(path.join(dir, "users.json")) && fs.existsSync(path.join(dir, "users.json.imported")));

    // numbering continues after the highest imported number
    assert.equal(Number((await td.owner.query("SELECT nextval('order_number_seq') AS n")).rows[0].n), 1008);
    assert.equal(Number((await td.owner.query("SELECT nextval('enquiry_number_seq') AS n")).rows[0].n), 42);

    // an order whose customer no longer exists is kept, unlinked
    const orders = (await td.owner.query("SELECT number, user_id FROM orders ORDER BY number")).rows;
    assert.equal(orders[0].user_id, uid); assert.equal(orders[1].user_id, null);

    // the previous version's password hash still works, and the old session token is still valid
    const app = express(); app.use(express.json());
    setupAuth(app, td.db, (_q, _r, n) => n());
    const server = await new Promise<import("node:http").Server>((res) => { const s = app.listen(0, "127.0.0.1", () => res(s)); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const login = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "9876543210", password: "old-password-1" }) });
      assert.equal(login.status, 200);
      const me = await fetch(base + "/api/me", { headers: { authorization: "Bearer old-session-token".padEnd(40, "x") } });
      assert.equal(me.status, 401, "(sanity) a made-up token is still refused");
      const real = crypto.createHash("sha256").update("old-session-token").digest("hex");
      assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM customer_sessions WHERE token_hash = $1", [real])).rows[0].n), 1);
    } finally { await new Promise<void>((res) => server.close(() => res())); }

    assert.equal(await createAdminConfig(td.db).enabled(), true, "2-step login settings carried over");

    // a second run (or a second replica starting up) changes nothing
    assert.equal(await importLegacyJson(td.db, dir), null);
    assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM orders")).rows[0].n), 2);
  } finally { await td.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});

dbTest("import never overwrites data that is already in the database", async () => {
  const td = await createTestDb();
  const { dir } = legacyDir();
  try {
    await td.db.q({ role: "system" }, "INSERT INTO users (id, name, phone, pw_salt, pw_hash) VALUES ($1,'Existing','9000000009','s','h')", [hex()]);
    const r = await importLegacyJson(td.db, dir);
    assert.equal(r!.users, 0);
    assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM users")).rows[0].n), 1);
    assert.equal(r!.orders, 2, "other kinds of data that were still empty are imported");
  } finally { await td.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});

dbTest("two replicas starting at the same time import exactly once", async () => {
  const td = await createTestDb();
  const { dir } = legacyDir();
  try {
    const [a, b] = await Promise.all([importLegacyJson(td.db, dir), importLegacyJson(td.db, dir)]);
    assert.equal([a, b].filter((x) => x && x.orders === 2).length, 1);
    assert.equal(Number((await td.owner.query("SELECT count(*) AS n FROM orders")).rows[0].n), 2);
  } finally { await td.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});

dbTest("with no legacy files there is nothing to do", async () => {
  const td = await createTestDb();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "empty-"));
  try { assert.equal(await importLegacyJson(td.db, dir), null); } finally { await td.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});
