import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers/loadPage.mjs';

/** Runs the real page and real scripts in jsdom and drives the event layer with real DOM events. */
const page = loadPage();
const { window: w, document: d } = page;
await new Promise((r) => setTimeout(r, 400)); // let the page finish its first render
after(() => w.close());

const click = (el, init = {}) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
const spy = (name) => {
  const calls = [];
  const original = w[name];
  w[name] = function (...args) { calls.push({ args, self: this }); };
  return { calls, restore: () => { w[name] = original; } };
};
const mount = (html) => {
  const box = d.createElement('div');
  box.innerHTML = html;
  d.body.appendChild(box);
  return box;
};

test('the page boots without script errors and renders its catalogue', () => {
  assert.deepEqual(page.errors, []);
  assert.ok(d.querySelectorAll('[data-on-click="openSareeModal"]').length >= 5, 'product cards are rendered');
});

test('no element in the live DOM carries an inline event-handler attribute', () => {
  const offenders = [...d.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => /^on[a-z]+$/i.test(a.name)));
  assert.equal(offenders.length, 0);
});

test('every action present in the live DOM is allowlisted and resolves to a function', () => {
  const names = new Set();
  d.querySelectorAll('*').forEach((e) => [...e.attributes].forEach((a) => { if (/^data-on-/.test(a.name)) names.add(a.value); }));
  assert.ok(names.size > 25);
  for (const n of names) assert.equal(typeof w[n], 'function', n);
});

test('clicking a product card calls openSareeModal with that product\'s id, with `this` as the card', () => {
  const card = d.querySelector('[data-on-click="openSareeModal"]');
  const expected = JSON.parse(card.getAttribute('data-args-click'))[0];
  const s = spy('openSareeModal');
  try {
    click(card);
    assert.equal(s.calls.length, 1);
    assert.deepEqual(s.calls[0].args, [expected]);
    assert.equal(s.calls[0].self, card);
  } finally { s.restore(); }
});

test('data-stop: an inner button runs its own action and does not trigger the card behind it', () => {
  const inner = d.querySelector('[data-on-click="addToBag"][data-stop-click]');
  assert.ok(inner, 'a stop-propagation button exists in the page');
  const open = spy('openSareeModal'), add = spy('addToBag');
  try {
    click(inner);
    assert.equal(add.calls.length, 1);
    assert.equal(open.calls.length, 0, 'the click did not bubble to the card');
  } finally { open.restore(); add.restore(); }
});

test('without data-stop a click does bubble to parents, like an inline handler would', () => {
  const box = mount(`<div data-on-click="searchPickSaree" data-args-click='["outer"]'><button id="in" data-on-click="removeCartLine" data-args-click='[7]'>x</button></div>`);
  const a = spy('searchPickSaree'), b = spy('removeCartLine');
  try {
    click(box.querySelector('#in'));
    assert.equal(b.calls.length, 1); assert.equal(a.calls.length, 1);
    assert.deepEqual(a.calls[0].args, ['outer']);
  } finally { a.restore(); b.restore(); box.remove(); }
});

test('data-prevent cancels the browser default (anchor navigation)', () => {
  const box = mount(`<a href="#contact" id="a" data-on-click="sbtScrollToId" data-prevent-click="1" data-args-click='["contact"]'>go</a>`);
  const s = spy('sbtScrollToId');
  try {
    const ev = new w.MouseEvent('click', { bubbles: true, cancelable: true });
    box.querySelector('#a').dispatchEvent(ev);
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(s.calls[0].args, ['contact']);
  } finally { s.restore(); box.remove(); }
});

test('SECURITY: names that are not allowlisted are never called, however they are spelled', () => {
  const evil = ['alert', 'eval', 'constructor', '__proto__', 'toString', 'document.write', 'window.alert', 'setTimeout', 'Function', 'fetch', 'open'];
  const box = mount(evil.map((n, i) => `<button id="e${i}" data-on-click="${n}" data-args='["x"]'>x</button>`).join(''));
  const warned = [];
  const realWarn = w.console.warn; w.console.warn = (...a) => warned.push(a.join(' '));
  let alerts = 0; const realAlert = w.alert; w.alert = () => { alerts++; };
  try {
    evil.forEach((_, i) => assert.doesNotThrow(() => click(box.querySelector(`#e${i}`))));
    assert.equal(alerts, 0);
    assert.equal(warned.length, evil.length, 'each refusal is logged');
  } finally { w.console.warn = realWarn; w.alert = realAlert; box.remove(); }
});

test('SECURITY: JSON arguments cannot smuggle in objects that expose globals or prototypes', () => {
  const box = mount(`<button id="b" data-on-click="searchPickSaree" data-args-click='[{"$":"constructor"},{"$":"__proto__"},{"$":"window"}]'>x</button>`);
  const s = spy('searchPickSaree');
  try {
    click(box.querySelector('#b'));
    assert.deepEqual(s.calls[0].args, [undefined, undefined, undefined]);
  } finally { s.restore(); box.remove(); }
});

test('SECURITY: hostile names (quotes, markup, ampersands) survive act() exactly, and never create elements or attributes', () => {
  const hostile = `O'Brien "quoted" <img src=x onerror=alert(1)> &amp; \`tick\` ${'$'}{x} \\`;
  const box = mount(`<button id="b" ${w.act('click', 'adminRemoveCollection', [hostile])}>x</button><i></i>`);
  assert.equal(box.children.length, 2, 'the hostile text did not create an extra element');
  assert.equal(box.querySelectorAll('img').length, 0);
  assert.equal([...box.querySelector('#b').attributes].map((a) => a.name).sort().join(','), 'data-args-click,data-on-click,id');
  const s = spy('adminRemoveCollection');
  try {
    click(box.querySelector('#b'));
    assert.deepEqual(s.calls[0].args, [hostile], 'the original string arrives intact');
  } finally { s.restore(); box.remove(); }
});

test('`this`, `event` and `this.value` markers resolve for change/submit/input events', () => {
  const box = mount(`<select id="s" data-on-change="filterByCategory" data-args-change='[{"$":"value"}]'><option value="Cotton" selected>c</option></select>
    <form id="f" data-on-submit="submitReviewOrRecommendation" data-args-submit='[{"$":"event"}]'></form>
    <input id="i" data-on-input="handleCatalogSearch" data-args-input='[{"$":"value"}]' />`);
  const a = spy('filterByCategory'), b = spy('submitReviewOrRecommendation'), c = spy('handleCatalogSearch');
  try {
    box.querySelector('#s').dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.deepEqual(a.calls[0].args, ['Cotton']);
    box.querySelector('#f').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(b.calls[0].args[0].type, 'submit');
    const input = box.querySelector('#i'); input.value = 'kanchi';
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    assert.deepEqual(c.calls[0].args, ['kanchi']);
  } finally { a.restore(); b.restore(); c.restore(); box.remove(); }
});

test('image fallback: swaps to the fallback once and cannot loop', () => {
  const box = mount(`<img id="p" src="/broken.jpg" ${w.act('error', 'imgFallback', ['/fallback.jpg'])} alt="">`);
  const img = box.querySelector('#p');
  img.dispatchEvent(new w.Event('error'));            // error events do not bubble; the dispatcher listens during capture
  assert.ok(img.src.endsWith('/fallback.jpg'));
  assert.ok(!img.hasAttribute('data-on-error'), 'the hook is removed so a broken fallback cannot loop');
  img.src = '/another.jpg';
  img.dispatchEvent(new w.Event('error'));
  assert.ok(img.src.endsWith('/another.jpg'), 'second failure is left alone');
  box.remove();
});

test('composite actions run their steps in the original order with the original arguments', () => {
  const order = [];
  const stubs = ['addToBag', 'closeSareeModal', 'toggleCartDrawer', 'closeSearchModal', 'openSareeModal', 'toggleWishlistDrawer', 'closeMobileMore', 'openSearchModal'].map((n) => {
    const orig = w[n]; w[n] = (...a) => order.push([n, ...a]); return () => { w[n] = orig; };
  });
  try {
    w.eval("selectedModalSwatchName = 'Haldi Gold'"); // a page-level `let`, so it is set from inside the page
    w.modalAddToBag('id1');
    assert.deepEqual(order.splice(0), [['addToBag', 'id1', 'Haldi Gold'], ['closeSareeModal'], ['toggleCartDrawer', true]]);
    w.wishlistMoveToBag('id2');
    assert.deepEqual(order.splice(0), [['addToBag', 'id2'], ['toggleWishlistDrawer', false], ['toggleCartDrawer', true]]);
    w.searchPickSaree('id3');
    assert.deepEqual(order.splice(0), [['closeSearchModal'], ['openSareeModal', 'id3']]);
    w.moreOpenSearch();
    assert.deepEqual(order.splice(0), [['closeMobileMore'], ['openSearchModal']]);
    w.openSareeOnEnter('id4', { key: 'a' });
    assert.deepEqual(order.splice(0), [], 'only Enter opens the product');
    w.openSareeOnEnter('id4', { key: 'Enter' });
    assert.deepEqual(order.splice(0), [['openSareeModal', 'id4']]);
  } finally { stubs.forEach((r) => r()); }
});

test('the sticky-nav bag button is still found by its new attribute selector', () => {
  assert.ok(d.querySelector('button[data-on-click="toggleCartDrawer"]'));
});

test('REGRESSION: an element with several handlers keeps each handler\'s own arguments (the product card has mousemove + click + keydown)', () => {
  const card = [...d.querySelectorAll('article')].find((a) => a.hasAttribute('data-on-mousemove') && a.hasAttribute('data-on-keydown'));
  assert.ok(card, 'the multi-handler product card exists');
  const mv = JSON.parse(card.getAttribute('data-args-mousemove'));
  const kd = JSON.parse(card.getAttribute('data-args-keydown'));
  assert.deepEqual(mv, [{ $: 'event' }, { $: 'this' }], 'spotlight gets (event, element)');
  assert.equal(typeof kd[0], 'string', 'keydown gets the product id first');
  assert.equal(kd[1] && kd[1].$, 'event');
  // and it behaves: Enter opens the product, other keys do nothing, mouse movement drives the spotlight
  const open = spy('openSareeModal'), spot = spy('updateSpotlight');
  try {
    card.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    assert.equal(open.calls.length, 0);
    card.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.deepEqual(open.calls.map((c) => c.args), [[kd[0]]]);
    card.dispatchEvent(new w.MouseEvent('mousemove', { bubbles: true }));
    assert.equal(spot.calls.length, 1);
    assert.equal(spot.calls[0].args[0].type, 'mousemove'); assert.equal(spot.calls[0].args[1], card);
  } finally { open.restore(); spot.restore(); }
});

test('REGRESSION: no element anywhere uses the old unscoped data-args / data-stop / data-prevent', () => {
  const bad = [...d.querySelectorAll('*')].filter((e) => ['data-args', 'data-stop', 'data-prevent'].some((a) => e.hasAttribute(a)));
  assert.equal(bad.length, 0);
});
