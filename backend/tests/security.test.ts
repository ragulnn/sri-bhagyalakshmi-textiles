import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { RateLimiter, rateLimit, corsAllowlist, parseOrigins, httpsOnly, securityHeaders, sanitizeBody, jsonOnly, isId, errorHandler, requestId } from "../security.js";

async function serve(setup: (app: express.Express) => void) {
  const app = express();
  app.set("trust proxy", 1);
  setup(app);
  const server = await new Promise<import("node:http").Server>((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise<void>((r) => server.close(() => r())) };
}

test("RateLimiter allows up to max, then refuses until the window passes", async () => {
  const l = new RateLimiter();
  for (let i = 0; i < 3; i++) assert.equal(l.consume("k", 3, 80), false);
  assert.equal(l.consume("k", 3, 80), true);
  assert.ok(l.retryAfter("k", 80) >= 1);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(l.consume("k", 3, 80), false);
  l.stop();
});

test("RateLimiter keys are independent and reset() clears one", () => {
  const l = new RateLimiter();
  l.hit("a", 1000); l.hit("a", 1000);
  assert.equal(l.isLimited("a", 2, 1000), true);
  assert.equal(l.isLimited("b", 2, 1000), false);
  l.reset("a");
  assert.equal(l.isLimited("a", 2, 1000), false);
  l.stop();
});

test("RateLimiter memory is bounded when keys keep changing", () => {
  const l = new RateLimiter(100);
  for (let i = 0; i < 1000; i++) l.hit("k" + i, 60000);
  assert.ok((l as any).hits.size <= 100);
  l.stop();
});

test("rateLimit middleware answers 429 with Retry-After", async () => {
  const l = new RateLimiter();
  const s = await serve((app) => { app.use(rateLimit(l, { name: "t", max: 2, windowMs: 5000 })); app.get("/", (_q, r) => r.json({ ok: 1 })); });
  try {
    assert.equal((await fetch(s.base)).status, 200);
    assert.equal((await fetch(s.base)).status, 200);
    const third = await fetch(s.base);
    assert.equal(third.status, 429);
    assert.ok(Number(third.headers.get("retry-after")) >= 1);
  } finally { await s.close(); l.stop(); }
});

test("parseOrigins drops wildcards, garbage and non-http schemes, and normalises", () => {
  assert.deepEqual(parseOrigins("https://a.com/, *, javascript:alert(1), nonsense, http://b.com:8080"), ["https://a.com", "http://b.com:8080"]);
  assert.deepEqual(parseOrigins(undefined), []);
});

test("CORS: no allowlist means no CORS headers at all", async () => {
  const s = await serve((app) => { app.use(corsAllowlist([])); app.get("/", (_q, r) => r.json({})); app.post("/", (_q, r) => r.json({})); });
  try {
    const r = await fetch(s.base, { headers: { Origin: "https://evil.com" } });
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    assert.equal((await fetch(s.base, { method: "POST", headers: { Origin: "https://evil.com" } })).status, 200, "same-origin proxy traffic is unaffected");
  } finally { await s.close(); }
});

test("CORS: only listed origins get headers; other origins cannot make changes", async () => {
  const s = await serve((app) => { app.use(corsAllowlist(["https://shop.example"])); app.get("/", (_q, r) => r.json({})); app.post("/", (_q, r) => r.json({})); });
  try {
    const ok = await fetch(s.base, { headers: { Origin: "https://shop.example" } });
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://shop.example");
    assert.equal(ok.headers.get("vary")?.includes("Origin"), true);
    const pre = await fetch(s.base, { method: "OPTIONS", headers: { Origin: "https://shop.example", "Access-Control-Request-Method": "POST" } });
    assert.equal(pre.status, 204);
    const bad = await fetch(s.base, { headers: { Origin: "https://evil.example" } });
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
    assert.equal((await fetch(s.base, { method: "POST", headers: { Origin: "https://evil.example" } })).status, 403);
    assert.equal((await fetch(s.base, { method: "POST" })).status, 200, "non-browser clients send no Origin");
  } finally { await s.close(); }
});

test("HTTPS enforcement redirects GET, refuses other methods, and exempts /healthz", async () => {
  const s = await serve((app) => { app.use(httpsOnly(true)); app.get("/healthz", (_q, r) => r.send("ok")); app.get("/x", (_q, r) => r.send("x")); app.post("/x", (_q, r) => r.send("x")); });
  try {
    const g = await fetch(s.base + "/x?a=1", { redirect: "manual" });
    assert.equal(g.status, 308);
    assert.match(g.headers.get("location")!, /^https:\/\/127\.0\.0\.1:\d+\/x\?a=1$/);
    assert.equal((await fetch(s.base + "/x", { method: "POST" })).status, 400);
    assert.equal((await fetch(s.base + "/healthz")).status, 200);
    assert.equal((await fetch(s.base + "/x", { headers: { "X-Forwarded-Proto": "https" } })).status, 200);
  } finally { await s.close(); }
});

test("HTTPS enforcement is off by default", async () => {
  const s = await serve((app) => { app.use(httpsOnly(false)); app.get("/x", (_q, r) => r.send("x")); });
  try { assert.equal((await fetch(s.base + "/x")).status, 200); } finally { await s.close(); }
});

test("security headers: strict CSP, no-store on API, HSTS only over HTTPS", async () => {
  const s = await serve((app) => { app.use(requestId(), securityHeaders()); app.get("/api/a", (_q, r) => r.json({})); app.get("/img", (_q, r) => r.send("i")); });
  try {
    const a = await fetch(s.base + "/api/a");
    assert.match(a.headers.get("content-security-policy")!, /default-src 'none'/);
    assert.equal(a.headers.get("cache-control"), "no-store");
    assert.equal(a.headers.get("x-content-type-options"), "nosniff");
    assert.equal(a.headers.get("x-frame-options"), "DENY");
    assert.equal(a.headers.get("strict-transport-security"), null);
    assert.ok(a.headers.get("x-request-id"));
    const https = await fetch(s.base + "/api/a", { headers: { "X-Forwarded-Proto": "https" } });
    assert.match(https.headers.get("strict-transport-security")!, /max-age=31536000/);
    assert.equal((await fetch(s.base + "/img")).headers.get("cache-control"), null, "non-API routes may set their own caching");
  } finally { await s.close(); }
});

test("sanitizeBody strips invisible/bidi characters but never touches passwords", async () => {
  let seen: any;
  const s = await serve((app) => { app.use(express.json(), sanitizeBody()); app.post("/", (q, r) => { seen = q.body; r.json({}); }); });
  try {
    await fetch(s.base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Ra\u202Ej\u0000a\u200B", password: "p\u200Bw", list: ["a\u0007b"] }) });
    assert.equal(seen.name, "Raja");
    assert.equal(seen.list[0], "ab");
    assert.equal(seen.password, "p\u200Bw");
  } finally { await s.close(); }
});

test("sanitizeBody rejects prototype-pollution keys and excessive nesting", async () => {
  const s = await serve((app) => { app.use(express.json(), sanitizeBody()); app.post("/", (_q, r) => r.json({ ok: 1 })); });
  try {
    const post = (b: string) => fetch(s.base, { method: "POST", headers: { "content-type": "application/json" }, body: b }).then((r) => r.status);
    assert.equal(await post('{"a":{"__proto__":{"x":1}}}'), 400);
    assert.equal(await post('{"constructor":{"prototype":{}}}'), 400);
    assert.equal(await post("[".repeat(40) + "]".repeat(40)), 400);
    assert.equal(await post('{"fine":{"nested":[1,2,{"ok":true}]}}'), 200);
  } finally { await s.close(); }
});

test("jsonOnly returns 415 for non-JSON bodies", async () => {
  const s = await serve((app) => { app.use(jsonOnly()); app.post("/", (_q, r) => r.json({})); });
  try {
    assert.equal((await fetch(s.base, { method: "POST", headers: { "content-type": "text/plain" }, body: "x" })).status, 415);
    assert.equal((await fetch(s.base, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "a=1" })).status, 415);
    assert.equal((await fetch(s.base, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 200);
    assert.equal((await fetch(s.base, { method: "POST" })).status, 200);
  } finally { await s.close(); }
});

test("isId accepts only 16 lowercase hex characters", () => {
  assert.equal(isId("0123456789abcdef"), true);
  for (const v of ["__proto__", "ABCDEF0123456789", "0123456789abcde", "0123456789abcdef0", "", null, 5, {}]) assert.equal(isId(v), false);
});

test("error responses never contain stack traces, paths or the original message", async () => {
  const origErr = console.error; console.error = () => {};
  const s = await serve((app) => {
    app.use(requestId());
    app.get("/boom", () => { throw new Error("SELECT * FROM users WHERE password='hunter2' at /app/secret.ts:9"); });
    app.get("/bad", (_q, _r, next) => next(Object.assign(new Error("secret detail"), { status: 400 })));
    app.use(errorHandler());
  });
  try {
    const r = await fetch(s.base + "/boom");
    const text = await r.text();
    assert.equal(r.status, 500);
    assert.ok(!/hunter2|SELECT|secret\.ts|at \//.test(text));
    assert.ok(JSON.parse(text).requestId);
    const b = await fetch(s.base + "/bad");
    assert.equal(b.status, 400);
    assert.ok(!(await b.text()).includes("secret detail"));
  } finally { console.error = origErr; await s.close(); }
});
