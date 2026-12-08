import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { defaultSettings, normalizeWhatsApp, sanitizeSettings, setupSettings, toPublic } from '../settings.js';
import { setupEnquiries } from '../enquiries.js';
import { setupOrders } from '../orders.js';
import { createCatalogue } from '../catalogue.js';
import { createTestDb, dbTest } from './helpers/testdb.js';

const ADMIN = 'admin-token';
const requireAdmin: express.RequestHandler = (req, res, next) =>
  req.headers.authorization === `Bearer ${ADMIN}` ? next() : res.status(401).json({ error: 'Please log in again.' });

async function fixture() {
  const td = await createTestDb();
  const app = express();
  app.use(express.json());
  const { getSettings } = setupSettings(app, td.db, requireAdmin);

  // minimal in-memory catalogue so the real order routes can run
  const store = {
    categories: [{ id: 'c1', name: 'Silk' }],
    sarees: [
      { id: 's1', sku: 'SBT-1', name: 'Test Silk', price: 1000, inStock: true, stockQuantity: 10, mainImage: '/x.jpg', colors: [] }
    ]
  };
  const catalogue = createCatalogue(td.db, () => store);
  await catalogue.ensure();
  setupOrders(app, td.db, requireAdmin, catalogue, async () => null, getSettings);
  setupEnquiries(app, td.db, requireAdmin, getSettings);

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (route: string, method = 'GET', body?: unknown, admin = false) => {
    const res = await fetch(base + route, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(admin ? { Authorization: `Bearer ${ADMIN}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: res.status, body: await res.json().catch(() => ({})) as any };
  };
  return { call, db: td.db, td, getSettings, close: async () => { await new Promise<void>((r) => server.close(() => r())); await td.dispose(); } };
}

/* ---------- pure validation ---------- */

test('normalizeWhatsApp adds India code to 10-digit numbers and strips punctuation', () => {
  assert.equal(normalizeWhatsApp('73586 16601'), '917358616601');
  assert.equal(normalizeWhatsApp('+91 73586-16601'), '917358616601');
  assert.equal(normalizeWhatsApp('07358616601'), '917358616601');
  assert.equal(normalizeWhatsApp('+1 415 555 2671'), '14155552671');
  assert.equal(normalizeWhatsApp('12345'), null);
  assert.equal(normalizeWhatsApp('not a number'), null);
});

test('sanitizeSettings accepts the defaults', () => {
  const r = sanitizeSettings(defaultSettings());
  assert.equal('error' in r, false);
});

test('sanitizeSettings fills anything missing from the defaults', () => {
  const r = sanitizeSettings({ contact: { whatsappNumber: '9876543210' } });
  assert.ok(!('error' in r));
  if ('error' in r) return;
  assert.equal(r.value.contact.whatsappNumber, '919876543210');
  assert.equal(r.value.commerce.shippingFee, 150);
  assert.ok(r.value.content.trustItems.length > 0);
});

test('sanitizeSettings rejects bad input with a readable message', () => {
  const bad = (patch: any) => {
    const r = sanitizeSettings(patch);
    assert.ok('error' in r, JSON.stringify(patch));
    return (r as { error: string }).error;
  };
  assert.match(bad({ contact: { whatsappNumber: '123' } }), /WhatsApp number/);
  assert.match(bad({ contact: { instagramUrl: 'javascript:alert(1)' } }), /https/);
  assert.match(bad({ contact: { email: 'nope' } }), /email/);
  assert.match(bad({ commerce: { orderMode: 'free-for-all' } }), /order/i);
  assert.match(bad({ commerce: { shippingFee: -5 } }), /Shipping fee/);
  assert.match(bad({ commerce: { coupons: [{ code: 'AB', percent: 10 }] } }), /Coupon codes/);
  assert.match(bad({ commerce: { coupons: [{ code: 'DIWALI', percent: 99 }] } }), /between 1 and 90/);
  assert.match(bad({ commerce: { coupons: [{ code: 'DIWALI', percent: 10 }, { code: 'diwali', percent: 20 }] } }), /twice/);
  assert.match(bad({ content: { announcement: { enabled: true, text: '' } } }), /announcement/i);
  assert.match(bad({ content: { heroTitle: '   ' } }), /cannot be empty/);
  assert.match(bad({ wholesale: { quantityOptions: [] } }), /quantity/i);
  assert.match(bad({ contact: { phones: [{ label: '', number: 'abc' }] } }), /valid phone/);
  assert.match(bad('nonsense'), /Invalid/);
});

test('sanitizeSettings drops blank phone and coupon rows instead of failing', () => {
  const r = sanitizeSettings({
    contact: { phones: [{ label: 'x', number: '' }, { label: 'main', number: '7358656601' }] },
    commerce: { coupons: [{ code: '', percent: '' }, { code: 'save5', percent: '5' }] }
  });
  assert.ok(!('error' in r));
  if ('error' in r) return;
  assert.deepEqual(r.value.contact.phones, [{ label: 'main', number: '7358656601' }]);
  assert.deepEqual(r.value.commerce.coupons, [{ code: 'SAVE5', percent: 5 }]);
});

test('toPublic hides coupon codes', () => {
  const pub = toPublic(defaultSettings()) as any;
  assert.equal(pub.commerce.coupons, undefined);
  assert.equal(pub.commerce.couponsAvailable, true);
});

/* ---------- settings routes ---------- */

dbTest('public settings are readable by anyone and never include coupon codes', async () => {
  const f = await fixture();
  try {
    const r = await f.call('/api/settings');
    assert.equal(r.status, 200);
    assert.equal(r.body.settings.contact.whatsappNumber, '917358616601');
    assert.equal(JSON.stringify(r.body).includes('LOOM10'), false);
  } finally {
    await f.close();
  }
});

dbTest('admin settings routes require the admin', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call('/api/admin/settings')).status, 401);
    assert.equal((await f.call('/api/admin/settings', 'PUT', defaultSettings())).status, 401);
    const r = await f.call('/api/admin/settings', 'GET', undefined, true);
    assert.equal(r.status, 200);
    assert.ok(r.body.settings.commerce.coupons.length > 0);
  } finally {
    await f.close();
  }
});

dbTest('changing the WhatsApp number in admin changes what every visitor receives, and survives a restart', async () => {
  const f = await fixture();
  try {
    const current = (await f.call('/api/admin/settings', 'GET', undefined, true)).body.settings;
    current.contact.whatsappNumber = '+91 98765 43210';
    const saved = await f.call('/api/admin/settings', 'PUT', { settings: current }, true);
    assert.equal(saved.status, 200);
    assert.equal(saved.body.settings.contact.whatsappNumber, '919876543210');

    const visitor = await f.call('/api/settings');
    assert.equal(visitor.body.settings.contact.whatsappNumber, '919876543210');

    // a fresh server on the same database (a restart, or another replica) still has the new number
    const app2 = express();
    app2.use(express.json());
    const again = setupSettings(app2, f.db, requireAdmin);
    assert.equal((await again.getSettings()).contact.whatsappNumber, '919876543210');
  } finally {
    await f.close();
  }
});

dbTest('an invalid save is refused and leaves the old settings in place', async () => {
  const f = await fixture();
  try {
    const current = (await f.call('/api/admin/settings', 'GET', undefined, true)).body.settings;
    current.contact.whatsappNumber = '12';
    const r = await f.call('/api/admin/settings', 'PUT', current, true);
    assert.equal(r.status, 400);
    assert.match(r.body.error, /WhatsApp/);
    assert.equal((await f.getSettings()).contact.whatsappNumber, '917358616601');
  } finally {
    await f.close();
  }
});

/* ---------- order mode, coupons and shipping follow the settings ---------- */

const orderBody = (coupon?: string) => ({
  customer: { name: 'Asha', phone: '9876543210', address: '12 Temple Road, Salem' },
  items: [{ id: 's1', quantity: 1 }],
  ...(coupon ? { coupon } : {})
});

async function setMode(f: Awaited<ReturnType<typeof fixture>>, patch: (s: any) => void) {
  const s = (await f.call('/api/admin/settings', 'GET', undefined, true)).body.settings;
  patch(s);
  const r = await f.call('/api/admin/settings', 'PUT', s, true);
  assert.equal(r.status, 200, JSON.stringify(r.body));
}

dbTest('online orders are only accepted when the admin turns on online mode', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call('/api/orders', 'POST', orderBody())).status, 503); // default: whatsapp mode
    await setMode(f, (s) => (s.commerce.orderMode = 'online'));
    assert.equal((await f.call('/api/orders', 'POST', orderBody())).status, 200);
    await setMode(f, (s) => (s.commerce.orderMode = 'browse'));
    assert.equal((await f.call('/api/orders', 'POST', orderBody())).status, 503);
  } finally {
    await f.close();
  }
});

dbTest('shipping fee and free-shipping amount come from the settings', async () => {
  const f = await fixture();
  try {
    await setMode(f, (s) => {
      s.commerce.orderMode = 'online';
      s.commerce.shippingFee = 99;
      s.commerce.freeShippingAbove = 5000;
    });
    const r = await f.call('/api/orders', 'POST', orderBody());
    assert.equal(r.body.order.shipping, 99);
    assert.equal(r.body.order.total, 1000 + 99);

    await setMode(f, (s) => (s.commerce.freeShippingAbove = 500));
    const free = await f.call('/api/orders', 'POST', orderBody());
    assert.equal(free.body.order.shipping, 0);
  } finally {
    await f.close();
  }
});

dbTest('coupons come from the settings and work in WhatsApp mode, but not browse-only mode', async () => {
  const f = await fixture();
  try {
    await setMode(f, (s) => (s.commerce.coupons = [{ code: 'DIWALI', percent: 15 }]));
    assert.deepEqual((await f.call('/api/coupon', 'POST', { code: 'diwali' })).body, { percent: 15 });
    assert.equal((await f.call('/api/coupon', 'POST', { code: 'LOOM10' })).status, 404); // old code gone

    await setMode(f, (s) => (s.commerce.orderMode = 'browse'));
    assert.equal((await f.call('/api/coupon', 'POST', { code: 'DIWALI' })).status, 503);

    await setMode(f, (s) => (s.commerce.orderMode = 'online'));
    const r = await f.call('/api/orders', 'POST', orderBody('DIWALI'));
    assert.equal(r.body.order.discount, 150);
  } finally {
    await f.close();
  }
});

/* ---------- wholesale enquiries ---------- */

const enquiry = (over: any = {}) => ({
  name: 'Ravi',
  business: 'Ravi Silks',
  city: 'Madurai, TN',
  phone: '98765 43210',
  category: 'All collections',
  quantity: '25 - 50 sarees',
  note: 'Need bridal colours',
  ...over
});

dbTest('a wholesale enquiry is stored and visible only to the admin', async () => {
  const f = await fixture();
  try {
    const sent = await f.call('/api/enquiries', 'POST', enquiry());
    assert.equal(sent.status, 200);
    assert.equal((await f.call('/api/admin/enquiries')).status, 401);
    const list = (await f.call('/api/admin/enquiries', 'GET', undefined, true)).body.enquiries;
    assert.equal(list.length, 1);
    assert.equal(list[0].phone, '9876543210');
    assert.equal(list[0].status, 'new');

    const upd = await f.call(`/api/admin/enquiries/${list[0].id}`, 'PUT', { status: 'contacted' }, true);
    assert.equal(upd.status, 200);
    assert.equal((await f.call('/api/admin/enquiries', 'GET', undefined, true)).body.enquiries[0].status, 'contacted');
    assert.equal((await f.call(`/api/admin/enquiries/${list[0].id}`, 'PUT', { status: 'weird' }, true)).status, 400);

    assert.equal((await f.call(`/api/admin/enquiries/${list[0].id}`, 'DELETE', undefined, true)).status, 200);
    assert.equal((await f.call('/api/admin/enquiries', 'GET', undefined, true)).body.enquiries.length, 0);
  } finally {
    await f.close();
  }
});

dbTest('enquiry validation, spam trap and rate limit', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry({ name: '' }))).status, 400);
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry({ phone: '123' }))).status, 400);
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry({ note: 'x'.repeat(1001) }))).status, 400);

    // bots fill the hidden field: looks successful, stores nothing
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry({ website: 'http://spam' }))).status, 200);
    assert.equal((await f.call('/api/admin/enquiries', 'GET', undefined, true)).body.enquiries.length, 0);

    for (let i = 0; i < 5; i++) assert.equal((await f.call('/api/enquiries', 'POST', enquiry())).status, 200);
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry())).status, 429);
  } finally {
    await f.close();
  }
});

dbTest('enquiries are refused while the admin has switched the wholesale section off', async () => {
  const f = await fixture();
  try {
    await setMode(f, (s) => (s.sections.wholesale = false));
    assert.equal((await f.call('/api/enquiries', 'POST', enquiry())).status, 404);
  } finally {
    await f.close();
  }
});
