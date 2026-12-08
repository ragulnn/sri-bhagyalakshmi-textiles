import { test } from "node:test";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:13000";
const ADMIN_PASSWORD = "integration-test-admin-password";

async function request(path, options = {}) {
  return fetch(`${BASE_URL}${path}`, options);
}

async function getAdminToken() {
  const response = await request("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(typeof data.token, "string");
  return data.token;
}

test("health endpoint returns OK", async () => {
  const response = await request("/healthz");

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "ok");
});

test("catalogue endpoint returns categories and sarees", async () => {
  const response = await request("/api/store");

  assert.equal(response.status, 200);

  const data = await response.json();
  assert.ok(Array.isArray(data.categories));
  assert.ok(Array.isArray(data.sarees));
});

test("admin catalogue endpoint rejects requests without a token", async () => {
  const response = await request("/api/admin/store", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ categories: [], sarees: [] }),
  });

  assert.equal(response.status, 401);
});

test("admin login rejects an incorrect password", async () => {
  const response = await request("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "definitely-the-wrong-password" }),
  });

  assert.equal(response.status, 401);
});

test("admin login accepts the isolated test password", async () => {
  await getAdminToken();
});

test("catalogue validation rejects invalid input", async () => {
  const token = await getAdminToken();

  const response = await request("/api/admin/store", {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ categories: "not-an-array", sarees: [] }),
  });

  assert.equal(response.status, 400);
});

test("valid catalogue updates persist in the isolated test database", async () => {
  const token = await getAdminToken();

  const catalogue = {
    categories: [
      {
        id: "ci-category",
        name: "CI Test Category",
        heroImage: "",
      },
    ],
    sarees: [
      {
        id: "ci-saree",
        sku: "CI-TEST-001",
        name: "CI Test Saree",
        price: 999,
        categoryId: "ci-category",
        mainImage: "",
        fullSareeLayImage: "",
        galleryImages: [],
      },
    ],
  };

  const update = await request("/api/admin/store", {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(catalogue),
  });

  assert.equal(update.status, 200);

  const response = await request("/api/store");
  assert.equal(response.status, 200);

  const saved = await response.json();
  assert.ok(saved.categories.some((item) => item.id === "ci-category"));
  assert.ok(saved.sarees.some((item) => item.id === "ci-saree"));
});

// ---------------------------------------------------------------- security
// (kept to a single wrong password so the per-IP login lockout is never tripped by the suite)

test("API responses carry strict security headers and are never cached", async () => {
  const r = await request("/api/settings");
  assert.match(r.headers.get("content-security-policy") || "", /default-src 'none'/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.ok(r.headers.get("x-request-id"));
});

test("every admin API refuses anonymous callers, including routes that do not exist", async () => {
  for (const [method, path] of [["GET", "/api/admin/orders"], ["PUT", "/api/admin/store"], ["POST", "/api/admin/upload"], ["GET", "/api/admin/customers"], ["GET", "/api/admin/not-a-real-route"]]) {
    const r = await request(path, { method });
    assert.equal(r.status, 401, `${method} ${path}`);
  }
});

test("a logged-out admin token stops working", async () => {
  const token = await getAdminToken();
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await request("/api/admin/orders", { headers })).status, 200);
  await request("/api/admin/logout", { method: "POST", headers });
  assert.equal((await request("/api/admin/orders", { headers })).status, 401);
});

test("uploads are checked by content, not by filename or declared type", async () => {
  const token = await getAdminToken();
  const post = (type, body) => request("/api/admin/upload", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": type }, body });
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' + " ".repeat(100));
  assert.equal((await post("image/svg+xml", svg)).status, 400);
  assert.equal((await post("image/png", svg)).status, 400);
  assert.equal((await post("image/png", Buffer.from("<?php echo 1; ?>" + " ".repeat(100)))).status, 400);
});

test("oversized and prototype-polluting JSON bodies are refused before any work is done", async () => {
  const big = await request("/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "a".repeat(300000) }) });
  assert.equal(big.status, 413);
  const evil = await request("/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: '{"name":"x","__proto__":{"admin":true}}' });
  assert.equal(evil.status, 400);
  const form = await request("/api/auth/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "phone=1&password=2" });
  assert.equal(form.status, 415);
});

test("server errors never expose internals", async () => {
  const r = await request("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: "{not json" });
  assert.ok(r.status >= 400 && r.status < 500);
  const text = await r.text();
  assert.ok(!/at .*\.(ts|js):\d+|node_modules|SELECT |password/i.test(text));
});
