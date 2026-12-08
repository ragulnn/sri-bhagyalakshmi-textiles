import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { setupWebhooks, SCHEMES, sign, verifySignature, ReplayGuard } from "../webhooks.js";
import { createAuditLog, pgAuditSink } from "../audit.js";
import { createTestDb, dbTest, type TestDb } from "./helpers/testdb.js";

const SECRET = "whsec_0123456789abcdef";

async function fixture(scheme = SCHEMES.generic, shared?: TestDb, onEvent?: any) {
  const td = shared || (await createTestDb());
  const audit = createAuditLog(pgAuditSink(td.db), { stdout: false });
  const app = express();
  const { replay } = setupWebhooks(app, { secret: SECRET, scheme, audit, db: td.db, onEvent });
  const server = await new Promise<import("node:http").Server>((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/webhooks/inbound`;
  const send = async (body: string, h: Record<string, string>) => {
    const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json", ...h }, body });
    return { status: r.status, json: await r.json() as any };
  };
  const signed = (body: string, id: string, ts = Math.floor(Date.now() / 1000), secret = SECRET) => ({
    "x-signature": sign(scheme, secret, body, ts), "x-timestamp": String(ts), "x-event-id": id });
  const auditText = async () => { await audit.flush(); return (await td.owner.query("SELECT line FROM audit_log ORDER BY seq")).rows.map((r) => r.line).join("\n"); };
  return { send, signed, replay, td, auditText, close: async () => { await audit.flush(); await new Promise<void>((r) => server.close(() => r())); if (!shared) await td.dispose(); } };
}

dbTest("a correctly signed, fresh, first-time event is accepted and handed to the handler", async () => {
  const got: any[] = []; const f = await fixture(SCHEMES.generic, undefined, (e: any) => got.push(e));
  try {
    const body = JSON.stringify({ event: "payment.captured", amount: 500 });
    const r = await f.send(body, f.signed(body, "evt_000001"));
    assert.equal(r.status, 200);
    assert.equal(got.length, 1); assert.equal(got[0].body.amount, 500); assert.equal(got[0].id, "evt_000001");
  } finally { await f.close(); }
});

dbTest("tampered body, wrong secret, missing or short signature are all refused with the same answer", async () => {
  const f = await fixture();
  try {
    const body = JSON.stringify({ amount: 500 });
    const good = f.signed(body, "evt_000002");
    const results = [
      await f.send(JSON.stringify({ amount: 50000 }), good),
      await f.send(body, f.signed(body, "evt_000003", undefined, "wrong-secret-value-123")),
      await f.send(body, { ...good, "x-signature": "" }),
      await f.send(body, { ...good, "x-signature": "abcd" }),
      await f.send(body, { ...good, "x-signature": "zz".repeat(32) }),
      await f.send(body, { "x-event-id": "evt_000004" })
    ];
    for (const r of results) { assert.equal(r.status, 401); assert.deepEqual(r.json, { error: "Invalid webhook." }); }
  } finally { await f.close(); }
});

dbTest("old and far-future timestamps are rejected, even with a valid signature", async () => {
  const f = await fixture();
  try {
    const body = "{}"; const now = Math.floor(Date.now() / 1000);
    assert.equal((await f.send(body, f.signed(body, "evt_old001", now - 3600))).status, 401);
    assert.equal((await f.send(body, f.signed(body, "evt_fut001", now + 3600))).status, 401);
    assert.equal((await f.send(body, f.signed(body, "evt_ok0001", now - 60))).status, 200);
  } finally { await f.close(); }
});

dbTest("replaying a captured request is blocked and the handler runs once", async () => {
  let calls = 0; const f = await fixture(SCHEMES.generic, undefined, () => { calls++; });
  try {
    const body = JSON.stringify({ n: 1 }); const h = f.signed(body, "evt_replay1");
    assert.equal((await f.send(body, h)).json.duplicate, undefined);
    const again = await f.send(body, h);
    assert.equal(again.status, 200); assert.equal(again.json.duplicate, true);
    // same event id re-signed with a fresh timestamp is still the same event
    assert.equal((await f.send(body, f.signed(body, "evt_replay1"))).json.duplicate, true);
    assert.equal(calls, 1);
    assert.match(await f.auditText(), /webhook\.replay_blocked/);
  } finally { await f.close(); }
});

dbTest("replay protection holds across restarts and across replicas (shared database)", async () => {
  const td = await createTestDb();
  const f1 = await fixture(SCHEMES.generic, td); const f2 = await fixture(SCHEMES.generic, td);
  try {
    const body = "{}"; const h = f1.signed(body, "evt_persist1");
    assert.equal((await f1.send(body, h)).json.duplicate, undefined);
    assert.equal((await f2.send(body, h)).json.duplicate, true, "a different replica refuses the replay");
  } finally { await f1.close(); await f2.close(); await td.dispose(); }
});

dbTest("the same event delivered to two replicas at the same instant is processed exactly once", async () => {
  const td = await createTestDb(); let calls = 0;
  const f1 = await fixture(SCHEMES.generic, td, () => { calls++; }); const f2 = await fixture(SCHEMES.generic, td, () => { calls++; });
  try {
    const body = "{}"; const h = f1.signed(body, "evt_race001");
    const results = await Promise.all([f1.send(body, h), f2.send(body, h), f1.send(body, h), f2.send(body, h)]);
    assert.equal(results.filter((r) => r.json.duplicate === undefined).length, 1);
    assert.equal(calls, 1);
  } finally { await f1.close(); await f2.close(); await td.dispose(); }
});

dbTest("unauthenticated callers cannot fill the replay store", async () => {
  const f = await fixture();
  try {
    for (let i = 0; i < 20; i++) await f.send("{}", { "x-signature": "00".repeat(32), "x-timestamp": String(Math.floor(Date.now() / 1000)), "x-event-id": "evt_spam" + String(i).padStart(3, "0") });
    assert.equal(Number((await f.td.owner.query('SELECT count(*) AS n FROM webhook_events')).rows[0].n), 0);
  } finally { await f.close(); }
});

dbTest("if processing fails, the event is released so the sender's retry is processed", async () => {
  let fail = true; const f = await fixture(SCHEMES.generic, undefined, () => { if (fail) throw new Error("db down"); });
  const orig = console.error; console.error = () => {};
  try {
    const body = "{}"; const h = f.signed(body, "evt_retry01");
    assert.equal((await f.send(body, h)).status, 500);
    fail = false;
    const retry = await f.send(body, h);
    assert.equal(retry.status, 200); assert.equal(retry.json.duplicate, undefined);
  } finally { console.error = orig; await f.close(); }
});

dbTest("Razorpay style: HMAC over the raw body, replay decided by event id", async () => {
  const f = await fixture(SCHEMES.razorpay);
  try {
    const body = JSON.stringify({ event: "payment.captured" });
    const h = { "x-razorpay-signature": sign(SCHEMES.razorpay, SECRET, body), "x-razorpay-event-id": "rzp_evt_0001" };
    assert.equal((await f.send(body, h)).status, 200);
    assert.equal((await f.send(body, h)).json.duplicate, true);
    assert.equal((await f.send(body + " ", h)).status, 401, "any byte change breaks the signature");
  } finally { await f.close(); }
});

dbTest("malformed event ids are rejected", async () => {
  const f = await fixture();
  try {
    for (const id of ["", "a", "bad id with spaces", "x".repeat(200), "../../etc"]) {
      const body = "{}"; assert.equal((await f.send(body, f.signed(body, id))).status, 401, id);
    }
  } finally { await f.close(); }
});

test("a weak WEBHOOK_SECRET is refused at startup", () => {
  assert.throws(() => setupWebhooks(express(), { secret: "short", db: null as any }), /at least 16/);
});

test("verifySignature handles odd input without throwing", () => {
  for (const sig of ["", "sha256=", "not-hex", "ab", "A".repeat(1000)]) {
    const r = verifySignature(SCHEMES.razorpay, SECRET, Buffer.from("{}"), { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_000001" });
    assert.equal(r.ok, false);
  }
});

dbTest("ReplayGuard forgets ids after their lifetime", async () => {
  const td = await createTestDb();
  try {
    const g = new ReplayGuard(td.db, 50);
    assert.equal(await g.claim("evt_a00001"), true); assert.equal(await g.claim("evt_a00001"), false);
    await new Promise((r) => setTimeout(r, 80));
    await td.owner.query("DELETE FROM webhook_events WHERE expires_at < now()");
    assert.equal(await g.claim("evt_a00001"), true);
  } finally { await td.dispose(); }
});
