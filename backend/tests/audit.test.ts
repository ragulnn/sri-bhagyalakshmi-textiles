import { test } from "node:test";
import assert from "node:assert/strict";
import { createAuditLog, memoryAuditSink, pgAuditSink, diffCatalogue, diffSettings, maskPhone, type AuditSink } from "../audit.js";
import { createTestDb, dbTest } from "./helpers/testdb.js";

const ev = (action: string, extra = {}) => ({ kind: "admin" as const, action, actor: { role: "admin", id: "abc" }, ...extra });
const mk = (opts: Parameters<typeof createAuditLog>[1] = {}, sink: AuditSink & { rows?: any[] } = memoryAuditSink()) => ({ sink: sink as ReturnType<typeof memoryAuditSink>, log: createAuditLog(sink, { stdout: false, ...opts }) });

test("entries are chained, numbered and verifiable", async () => {
  const { sink, log } = mk();
  for (let i = 0; i < 5; i++) log.record(ev("a" + i));
  await log.flush();
  assert.deepEqual(await log.verify(), { ok: true, entries: 5 });
  const lines = sink.rows.map((r) => JSON.parse(r.line));
  assert.deepEqual(lines.map((l) => l.seq), [1, 2, 3, 4, 5]);
  assert.equal(lines[1].prev, lines[0].hash);
});

test("the chain continues when another writer (a restart, or another replica) uses the same store", async () => {
  const sink = memoryAuditSink();
  const a = createAuditLog(sink, { stdout: false }); a.record(ev("first")); await a.flush();
  const b = createAuditLog(sink, { stdout: false }); b.record(ev("second")); await b.flush();
  assert.deepEqual(await b.verify(), { ok: true, entries: 2 });
});

test("editing an entry is detected at that exact entry", async () => {
  const { sink, log } = mk();
  log.record(ev("a", { details: { price: 100 } })); log.record(ev("b")); log.record(ev("c"));
  await log.flush();
  sink.rows[0].line = sink.rows[0].line.replace('"price":100', '"price":1');
  const r = await log.verify();
  assert.equal(r.ok, false); assert.equal(r.line, 1);
});

test("deleting or reordering an entry is detected", async () => {
  const { sink, log } = mk();
  for (const a of ["a", "b", "c", "d"]) log.record(ev(a));
  await log.flush();
  const [r0, r1, r2, r3] = sink.rows.slice();
  sink.rows.splice(0, sink.rows.length, r0, r2, r3);
  assert.equal((await log.verify()).ok, false);
  sink.rows.splice(0, sink.rows.length, r0, r2, r1, r3);
  assert.equal((await log.verify()).ok, false);
});

test("keyed mode: a log rewritten without the key cannot verify", async () => {
  const sink = memoryAuditSink();
  const log = createAuditLog(sink, { stdout: false, hmacKey: "secret-key" });
  log.record(ev("a")); log.record(ev("b")); await log.flush();
  assert.equal((await log.verify()).ok, true);
  assert.equal((await createAuditLog(sink, { stdout: false, hmacKey: "other" }).verify()).ok, false);
  assert.equal((await createAuditLog(sink, { stdout: false }).verify()).ok, false, "plain sha256 cannot forge a keyed chain");
});

test("security-event floods are capped but admin actions are never dropped", async () => {
  const { sink, log } = mk({ maxSecurityPerMinute: 5 });
  for (let i = 0; i < 50; i++) log.record({ kind: "security", action: "admin.login_failed", ip: "1.2.3.4", outcome: "failure" });
  for (let i = 0; i < 10; i++) log.record(ev("catalogue.saved"));
  await log.flush();
  const lines = sink.rows.map((r) => JSON.parse(r.line));
  assert.equal(lines.filter((l) => l.kind === "security").length, 5);
  assert.equal(lines.filter((l) => l.action === "catalogue.saved").length, 10);
  assert.equal((await log.verify()).ok, true);
  log.record({ kind: "security", action: "admin.login_failed", ip: "9.9.9.9" });
  await log.flush();
  assert.equal(sink.rows.length, 16);
});

test("oversized details are truncated rather than bloating the log", async () => {
  const { sink, log } = mk();
  log.record(ev("big", { details: { blob: "x".repeat(50000) } })); await log.flush();
  assert.ok(sink.rows[0].line.length < 6000);
  assert.equal((await log.verify()).ok, true);
});

test("a failing store does not crash the caller, and the event still reaches stdout", async () => {
  const broken: AuditSink = { append: async () => { throw new Error("db down"); }, async *read() {} };
  const log = createAuditLog(broken, { stdout: false });
  const err = console.error, out = console.log; console.error = () => {};
  const seen: string[] = []; console.log = (m: any) => seen.push(String(m));
  try { assert.doesNotThrow(() => log.record(ev("x"))); await log.flush(); } finally { console.error = err; console.log = out; }
  assert.ok(seen.some((l) => l.startsWith("AUDIT_UNPERSISTED") && l.includes('"x"')));
});

/* ----------------------------------------------------- PostgreSQL storage */

dbTest("PostgreSQL: the audit table is append-only, even for the table owner", async () => {
  const td = await createTestDb();
  try {
    const log = createAuditLog(pgAuditSink(td.db), { stdout: false });
    log.record(ev("a")); log.record(ev("b")); await log.flush();
    assert.deepEqual(await log.verify(), { ok: true, entries: 2 });
    // The application, even acting as admin: no policy allows changing or removing rows, so nothing is touched.
    const upd = await td.db.tx({ role: "admin" }, (c) => c.query("UPDATE audit_log SET line = 'x'"));
    const del = await td.db.tx({ role: "admin" }, (c) => c.query("DELETE FROM audit_log"));
    if (td.rls) { assert.equal(upd.rowCount, 0, "UPDATE by app changed nothing"); assert.equal(del.rowCount, 0, "DELETE by app removed nothing"); }
    await assert.rejects(() => td.db.pool.query("TRUNCATE audit_log"), undefined, "TRUNCATE by app");
    // The table owner is stopped by the trigger.
    await assert.rejects(() => td.owner.query("UPDATE audit_log SET line = 'x'"), /append-only/);
    await assert.rejects(() => td.owner.query("DELETE FROM audit_log"), /append-only/);
    await assert.rejects(() => td.owner.query("TRUNCATE audit_log"), /append-only/);
    assert.equal((await log.verify()).entries, 2);
  } finally { await td.dispose(); }
});

dbTest("PostgreSQL: several replicas writing at once still produce one valid, gap-free chain", async () => {
  const td = await createTestDb();
  try {
    const replicas = [0, 1, 2].map(() => createAuditLog(pgAuditSink(td.db), { stdout: false, hmacKey: "k" }));
    await Promise.all(replicas.flatMap((r, i) => Array.from({ length: 40 }, (_, j) => (r.record(ev(`r${i}-${j}`)), Promise.resolve()))));
    await Promise.all(replicas.map((r) => r.flush()));
    const check = await replicas[0].verify();
    assert.deepEqual(check, { ok: true, entries: 120 });
    const seqs = (await td.owner.query("SELECT seq FROM audit_log ORDER BY seq")).rows.map((r) => Number(r.seq));
    assert.deepEqual(seqs, Array.from({ length: 120 }, (_, i) => i + 1));
  } finally { await td.dispose(); }
});

dbTest("PostgreSQL: only staff can read the audit log; anonymous roles cannot", async () => {
  const td = await createTestDb();
  try {
    const log = createAuditLog(pgAuditSink(td.db), { stdout: false });
    log.record(ev("secret-action")); await log.flush();
    if (!td.rls) return;
    assert.equal((await td.db.q({ role: "guest" }, "SELECT * FROM audit_log")).length, 0);
    assert.equal((await td.db.q({ role: "customer", userId: "0".repeat(16) }, "SELECT * FROM audit_log")).length, 0);
    assert.equal((await td.db.q({ role: "admin" }, "SELECT * FROM audit_log")).length, 1);
  } finally { await td.dispose(); }
});

dbTest("PostgreSQL: tampering done directly in the database (as the owner, bypassing the trigger) is still detected", async () => {
  const td = await createTestDb();
  try {
    const log = createAuditLog(pgAuditSink(td.db), { stdout: false, hmacKey: "k" });
    for (const a of ["a", "b", "c"]) log.record(ev(a));
    await log.flush();
    await td.owner.query("ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_change");
    await td.owner.query("UPDATE audit_log SET line = replace(line, '\"b\"', '\"forged\"') WHERE seq = 2");
    const r = await log.verify();
    assert.equal(r.ok, false); assert.equal(r.line, 2);
  } finally { await td.dispose(); }
});

test("diffCatalogue records who-changed-what for price, stock, additions and removals", () => {
  const before = { categories: [{ id: "c1", name: "Silk" }, { id: "c2", name: "Old" }], sarees: [
    { id: "1", sku: "A", name: "A", price: 100, stockQuantity: 5, inStock: true, categoryId: "c1" },
    { id: "2", sku: "B", name: "B", price: 200, stockQuantity: 1, inStock: true, categoryId: "c1" }] };
  const after = { categories: [{ id: "c1", name: "Pure Silk" }, { id: "c3", name: "New" }], sarees: [
    { id: "1", sku: "A", name: "A", price: 150, stockQuantity: 5, inStock: true, categoryId: "c1" },
    { id: "3", sku: "C", name: "C", price: 50, stockQuantity: 9, inStock: true, categoryId: "c1" }] };
  const d = diffCatalogue(before, after);
  assert.deepEqual(d.summary, { sareesAdded: 1, sareesRemoved: 1, sareesChanged: 1, categoriesAdded: 1, categoriesRemoved: 1, categoriesRenamed: 1 });
  const changed = d.changes.find((c: any) => c.change === "product_changed") as any;
  assert.deepEqual(changed.fields.price, { from: 100, to: 150 });
  assert.equal(diffCatalogue(after, after).empty, true);
});

test("diffCatalogue caps the number of detailed changes", () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: "s" + i, sku: "S" + i, name: "n", price: 1, categoryId: "c" }));
  const d = diffCatalogue({ categories: [], sarees: [] }, { categories: [], sarees: many });
  assert.equal(d.summary.sareesAdded, 300);
  assert.ok(d.changes.length <= 60);
});

test("diffSettings reports changes and hides coupon codes", () => {
  const a = { commerce: { shippingFee: 150, coupons: [{ code: "SECRET10", percent: 10 }] }, contact: { address: "x" } };
  const b = { commerce: { shippingFee: 199, coupons: [{ code: "SECRET10", percent: 10 }, { code: "NEW20", percent: 20 }] }, contact: { address: "x" } };
  const d = diffSettings(a, b);
  assert.deepEqual(d.changed["commerce.shippingFee"], { from: "150", to: "199" });
  assert.equal(d.changed["commerce.coupons"].to, "2 coupon(s)");
  assert.ok(!JSON.stringify(d).includes("SECRET10"));
  assert.equal(diffSettings(a, a).empty, true);
});

test("maskPhone keeps only the last four digits", () => {
  assert.equal(maskPhone("9876543210"), "******3210");
  assert.equal(maskPhone(null), "****");
});
