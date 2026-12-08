import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { validateStorefront, auditShape, okPhoto, setupStorefront } from '../storefront.js';
import { diffCatalogue } from '../audit.js';
import { createTestDb, dbTest } from './helpers/testdb.js';

const saree = (over: Record<string, unknown> = {}) => ({
  id: 'sbt-1', title: 'Temple Korvai', price: 24800, image: '/uploads/' + 'a'.repeat(24) + '.jpg',
  swatches: [{ name: 'Crimson', hex: '#8E1B20', images: ['https://example.com/a.jpg'] }], ...over
});
const doc = (sarees = [saree()], collections = ['Kanchipuram']) => ({ sarees, collections });

test('a normal catalogue is accepted and collection names are trimmed', () => {
  const r = validateStorefront(doc([saree()], ['  Kanchipuram  ']));
  assert.ok('value' in r);
  assert.deepEqual((r as any).value.collections, ['Kanchipuram']);
});

test('photos must be real links or our own uploads: no data: pictures, no javascript: links', () => {
  assert.equal(okPhoto('/uploads/x.jpg'), true);
  assert.equal(okPhoto('https://cdn.example.com/a.jpg'), true);
  assert.equal(okPhoto(''), true);
  assert.equal(okPhoto('data:image/png;base64,AAAA'), false);
  assert.equal(okPhoto('javascript:alert(1)'), false);
  assert.equal(okPhoto('//evil.example/x.jpg'), false);
  assert.ok('error' in validateStorefront(doc([saree({ image: 'data:image/png;base64,AAAA' })])));
  assert.ok('error' in validateStorefront(doc([saree({ swatches: [{ name: 'x', images: ['javascript:alert(1)'] }] })])));
});

test('bad shapes are refused', () => {
  const bad: unknown[] = [
    null, [], {}, { sarees: [], collections: ['x'] }, doc([saree({ price: -1 })]), doc([saree({ price: 'free' })]),
    doc([saree({ title: '' })]), doc([saree({ id: '' })]), doc([saree(), saree()]), doc([saree()], []),
    doc([saree()], ['']), doc([saree({ swatches: [{ name: 'x', hex: 'red' }] })]),
    doc(Array.from({ length: 2001 }, (_, i) => saree({ id: 'id' + i })))
  ];
  for (const b of bad) assert.ok('error' in validateStorefront(b), JSON.stringify(b)?.slice(0, 80));
});

test('pasted HTML and attribute-breaking photo links are refused', () => {
  assert.ok('error' in validateStorefront(doc([saree({ title: '<img src=x onerror=alert(1)>' })])));
  assert.ok('error' in validateStorefront(doc([saree({ weave: 'silk <b>bold</b>' })])));
  assert.ok('error' in validateStorefront(doc([saree({ swatches: [{ name: '<script>x</script>' }] })])));
  assert.ok('error' in validateStorefront(doc([], ['<i>x</i>'])));
  for (const u of ['https://x.com/a.jpg" onerror="alert(1)', "https://x.com/a.jpg' onerror='x", 'https://x.com/a b.jpg', 'https://x.com/a.jpg<', '/uploads/a.jpg`', 'https://x.com/a\\b.jpg']) {
    assert.equal(okPhoto(u), false, u);
    assert.ok('error' in validateStorefront(doc([saree({ image: u })])), u);
  }
  assert.equal(okPhoto('https://images.unsplash.com/photo-1?auto=format&fit=crop&w=900&q=85'), true, 'normal photo links still work');
  assert.ok('value' in validateStorefront(doc([saree({ title: 'Kanchipuram Silk & Zari (Bridal) - 9 yard' })])), 'ampersands and brackets in names are fine');
});

test('prototype-pollution keys and over-long text are refused', () => {
  assert.ok('error' in validateStorefront(JSON.parse('{"sarees":[{"id":"a","title":"t","price":1,"__proto__":{"x":1}}],"collections":["c"]}')));
  assert.ok('error' in validateStorefront(doc([saree({ title: 'x'.repeat(201) })])));
  assert.ok('error' in validateStorefront(doc([saree({ weave: 'x'.repeat(2001) })])));
});

test('the audit trail can tell a price change, a removal and a hidden design apart', () => {
  const before = doc([saree(), saree({ id: 'b', title: 'B', price: 100 })], ['K']);
  const after = doc([saree({ price: 26000, available: false })], ['K', 'Cotton']);
  const diff = diffCatalogue(auditShape(before as any), auditShape(after as any));
  assert.equal(diff.summary.sareesChanged, 1);
  assert.equal(diff.summary.sareesRemoved, 1);
  assert.equal(diff.summary.categoriesAdded, 1);
  const changed: any = diff.changes.find((c: any) => c.change === 'product_changed');
  assert.deepEqual(changed.fields.price, { from: 24800, to: 26000 });
  assert.deepEqual(changed.fields.inStock, { from: true, to: false });
});

const ADMIN = 'admin-token';
const requireAdmin: express.RequestHandler = (req, res, next) =>
  req.headers.authorization === `Bearer ${ADMIN}` ? next() : res.status(401).json({ error: 'Please log in again.' });

async function fixture() {
  const td = await createTestDb();
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  const events: any[] = [];
  setupStorefront(app, td.db, requireAdmin, { record: (e: any) => events.push(e), fromReq: (_r: any, e: any) => events.push(e), flush: async () => {} } as any);
  const server: Server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, method = 'GET', body?: unknown, token?: string) => {
    const res = await fetch(base + path, {
      method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  return { td, events, call, close: async () => { server.close(); await td.dispose(); } };
}

dbTest('storefront: empty at first, visitors read what the admin saved, only an admin can save', async () => {
  const f = await fixture();
  try {
    assert.deepEqual((await f.call('/api/storefront')).body, { sarees: null, collections: null, updatedAt: null });
    assert.equal((await f.call('/api/admin/storefront', 'PUT', doc())).status, 401);
    assert.equal((await f.call('/api/admin/storefront', 'PUT', doc(), 'wrong')).status, 401);
    const saved = await f.call('/api/admin/storefront', 'PUT', doc(), ADMIN);
    assert.equal(saved.status, 200);
    const read = (await f.call('/api/storefront')).body;
    assert.equal(read.sarees[0].title, 'Temple Korvai');
    assert.deepEqual(read.collections, ['Kanchipuram']);
    assert.ok(read.updatedAt);
    assert.equal((await f.call('/api/admin/storefront', 'PUT', doc([saree({ price: 'x' as any })]), ADMIN)).status, 400);
    assert.equal((await f.call('/api/storefront')).body.sarees[0].price, 24800, 'a refused save changes nothing');
  } finally { await f.close(); }
});

dbTest('storefront: a price change is written to the audit trail with old and new values', async () => {
  const f = await fixture();
  try {
    await f.call('/api/admin/storefront', 'PUT', doc(), ADMIN);
    await f.call('/api/admin/storefront', 'PUT', doc([saree({ price: 26000 })]), ADMIN);
    const last = f.events[f.events.length - 1];
    assert.equal(last.action, 'storefront.saved');
    assert.deepEqual(last.details.changes[0].fields.price, { from: 24800, to: 26000 });
  } finally { await f.close(); }
});

dbTest('storefront: the database itself refuses a catalogue write from a visitor or a customer', async () => {
  const td = await createTestDb();
  try {
    if (!td.rls) return;
    for (const ctx of [{ role: 'guest' as const }, { role: 'customer' as const, userId: 'a'.repeat(16) }]) {
      await assert.rejects(td.db.q(ctx, `INSERT INTO storefront (id, payload) VALUES (1, '{}')`), /row-level security/);
    }
    await td.db.q({ role: 'admin' }, `INSERT INTO storefront (id, payload) VALUES (1, '{"sarees":[],"collections":[]}')`);
    assert.equal((await td.db.q({ role: 'guest' }, 'SELECT 1 FROM storefront')).length, 1);
    await td.db.q({ role: 'guest' }, `UPDATE storefront SET payload = '{"hacked":true}'`);
    assert.deepEqual((await td.db.q({ role: 'admin' }, 'SELECT payload FROM storefront'))[0].payload, { sarees: [], collections: [] });
    assert.equal((await td.db.pool.query('SELECT 1 FROM storefront')).rows.length, 0, 'no role set: sees nothing');
  } finally { await td.dispose(); }
});
