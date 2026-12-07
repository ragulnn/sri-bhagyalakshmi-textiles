import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { setupAuth } from "../auth.js";
import { createTestDb, dbTest } from "./helpers/testdb.js";

async function fixture() {
  const td = await createTestDb();
  const app = express();
  app.use(express.json());

  // Allow admin routes in tests. No production admin credentials are used.
  setupAuth(app, td.db, (_req, _res, next) => next());

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(
    route: string,
    method = "GET",
    body?: unknown,
    token?: string
  ) {
    const response = await fetch(`${baseUrl}${route}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });

    return {
      status: response.status,
      body: await response.json() as any,
      headers: response.headers
    };
  }

  async function close() {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await td.dispose();
  }

  return { request, close, td };
}

async function register(f: Awaited<ReturnType<typeof fixture>>, phone = "9876543210") {
  return f.request("/api/auth/register", "POST", {
    name: "Test Customer",
    phone,
    email: "customer@example.com",
    address: "Salem",
    password: "StrongPass123"
  });
}

dbTest("registration creates a user and returns a session token", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const result = await register(f);

  assert.equal(result.status, 200);
  assert.ok(result.body.token);
  assert.equal(result.body.user.phone, "9876543210");
  assert.equal(result.body.user.name, "Test Customer");
  assert.deepEqual(result.body.user.favourites, []);
  assert.equal("pwHash" in result.body.user, false);
  assert.equal("pwSalt" in result.body.user, false);
});

dbTest("registration rejects invalid input", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const missingName = await f.request("/api/auth/register", "POST", {
    name: "   ", phone: "9876543210", password: "StrongPass123"
  });
  assert.equal(missingName.status, 400);

  const badPhone = await f.request("/api/auth/register", "POST", {
    name: "Customer", phone: "123", password: "StrongPass123"
  });
  assert.equal(badPhone.status, 400);

  const badEmail = await f.request("/api/auth/register", "POST", {
    name: "Customer", phone: "9876543210",
    email: "not-an-email", password: "StrongPass123"
  });
  assert.equal(badEmail.status, 400);

  const shortPassword = await f.request("/api/auth/register", "POST", {
    name: "Customer", phone: "9876543210", password: "short"
  });
  assert.equal(shortPassword.status, 400);
});

dbTest("registration rejects duplicate phone numbers", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  assert.equal((await register(f)).status, 200);
  const duplicate = await register(f, "+91 9876543210");

  assert.equal(duplicate.status, 409);
});

dbTest("login accepts valid credentials and rejects invalid credentials", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  await register(f);

  const wrongPassword = await f.request("/api/auth/login", "POST", {
    phone: "9876543210", password: "WrongPassword123"
  });
  assert.equal(wrongPassword.status, 401);

  const wrongPhone = await f.request("/api/auth/login", "POST", {
    phone: "9123456789", password: "StrongPass123"
  });
  assert.equal(wrongPhone.status, 401);

  const login = await f.request("/api/auth/login", "POST", {
    phone: "+91 9876543210", password: "StrongPass123"
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  assert.equal(login.body.user.phone, "9876543210");
});

dbTest("profile route requires a valid session", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const anonymous = await f.request("/api/me");
  assert.equal(anonymous.status, 401);

  await register(f);
  const invalidToken = await f.request("/api/me", "GET", undefined, "not-a-token");
  assert.equal(invalidToken.status, 401);
});

dbTest("customer can update their profile and favourites", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const registration = await register(f);
  const token = registration.body.token;

  const profile = await f.request("/api/me", "PUT", {
    name: "Updated Customer",
    email: "updated@example.com",
    address: "New address"
  }, token);

  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.name, "Updated Customer");
  assert.equal(profile.body.user.email, "updated@example.com");

  const favourites = await f.request("/api/me/favourites", "PUT", {
    ids: ["saree-1", "saree-2", "saree-1"]
  }, token);

  assert.equal(favourites.status, 200);
  assert.deepEqual(favourites.body.favourites, ["saree-1", "saree-2"]);

  const invalidFavourites = await f.request("/api/me/favourites", "PUT", {
    ids: ["saree-1", ""]
  }, token);
  assert.equal(invalidFavourites.status, 400);

  const invalidProfile = await f.request("/api/me", "PUT", {
    name: "   ", email: "bad-email", address: ""
  }, token);
  assert.equal(invalidProfile.status, 400);
});

dbTest("logout invalidates the session", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const registration = await register(f);
  const token = registration.body.token;

  assert.equal((await f.request("/api/me", "GET", undefined, token)).status, 200);

  const logout = await f.request("/api/auth/logout", "POST", {});
  assert.equal(logout.status, 200);
  assert.equal(logout.body.ok, true);

  // Logout without the token above does not invalidate this user's session.
  const stillLoggedIn = await f.request("/api/me", "GET", undefined, token);
  assert.equal(stillLoggedIn.status, 200);

  await f.request("/api/auth/logout", "POST", {}, token);
  const loggedOut = await f.request("/api/me", "GET", undefined, token);
  assert.equal(loggedOut.status, 401);
});

dbTest("admin routes can list, reset, and delete customers", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const registration = await register(f);
  const userId = registration.body.user.id;
  const token = registration.body.token;

  const list = await f.request("/api/admin/customers");
  assert.equal(list.status, 200);
  assert.equal(list.body.customers.length, 1);
  assert.equal(list.headers.get("cache-control"), "no-store");

  const badPassword = await f.request(
    `/api/admin/customers/${userId}/password`, "POST", { password: "short" }
  );
  assert.equal(badPassword.status, 400);

  const reset = await f.request(
    `/api/admin/customers/${userId}/password`, "POST",
    { password: "NewStrongPass123" }
  );
  assert.equal(reset.status, 200);

  // A password reset revokes all existing sessions.
  assert.equal((await f.request("/api/me", "GET", undefined, token)).status, 401);

  const login = await f.request("/api/auth/login", "POST", {
    phone: "9876543210", password: "NewStrongPass123"
  });
  assert.equal(login.status, 200);

  const deleted = await f.request(`/api/admin/customers/${userId}`, "DELETE");
  assert.equal(deleted.status, 200);

  const missing = await f.request(`/api/admin/customers/${userId}`, "DELETE");
  assert.equal(missing.status, 404);
});

dbTest("saved addresses, the signed-in bag, consent and updates opt-in are kept per customer", async (t) => {
  const f = await fixture();
  t.after(() => f.close());

  const a = await f.request("/api/auth/register", "POST", {
    name: "Asha", phone: "9876543210", password: "StrongPass123", consentPrivacy: true, updatesOptIn: true
  });
  assert.equal(a.status, 200);
  assert.equal(a.body.user.consentPrivacy, true);
  assert.equal(a.body.user.updatesOptIn, true);
  assert.deepEqual(a.body.user.addresses, []);
  const b = await register(f, "9123456780");
  assert.equal(b.body.user.consentPrivacy, false, "consent is recorded exactly as given");

  const saved = await f.request("/api/me", "PUT", {
    name: "Asha", email: "", address: "", addresses: ["12 Silk St", "  ", "9 Temple Rd", "12 Silk St"], updatesOptIn: false
  }, a.body.token);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.user.addresses, ["12 Silk St", "9 Temple Rd"], "blanks and repeats dropped");
  assert.equal(saved.body.user.address, "12 Silk St", "the first one is kept in the old single-address field");
  assert.equal(saved.body.user.updatesOptIn, false);

  const tooMany = await f.request("/api/me", "PUT", { name: "Asha", addresses: Array.from({ length: 11 }, (_, i) => "a" + i) }, a.body.token);
  assert.equal(tooMany.status, 400);
  const notText = await f.request("/api/me", "PUT", { name: "Asha", addresses: [{ x: 1 }] }, a.body.token);
  assert.equal(notText.status, 400);

  const bag = await f.request("/api/me/cart", "PUT", { items: [{ id: "sbt-1", colour: "Crimson", qty: 2 }] }, a.body.token);
  assert.equal(bag.status, 200);
  assert.deepEqual(bag.body.cart, [{ id: "sbt-1", colour: "Crimson", qty: 2 }]);
  for (const items of [[{ id: "x", qty: 0 }], [{ id: "x", qty: 100 }], [{ id: "", qty: 1 }], [{ id: "x", qty: 1.5 }], "nope"]) {
    assert.equal((await f.request("/api/me/cart", "PUT", { items }, a.body.token)).status, 400, JSON.stringify(items));
  }
  assert.equal((await f.request("/api/me/cart", "PUT", { items: [] })).status, 401, "needs a signed-in customer");

  assert.deepEqual((await f.request("/api/me", "GET", undefined, a.body.token)).body.user.cart, [{ id: "sbt-1", colour: "Crimson", qty: 2 }]);
  assert.deepEqual((await f.request("/api/me", "GET", undefined, b.body.token)).body.user.cart, [], "another customer's bag is untouched");
});
