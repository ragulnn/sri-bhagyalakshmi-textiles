import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers/loadPage.mjs';

/**
 * Attribute-context XSS guard (OWASP ZAP: "User Controllable HTML Element Attribute").
 * Runs the real app.js and feeds the URL / attribute helpers hostile values.
 */
const page = loadPage();
const w = page.window;
await new Promise((r) => setTimeout(r, 400)); // first render
after(() => w.close());
const ev = (code) => w.eval(code);

test('safeUrl rejects script-running and smuggled schemes, keeps ordinary URLs', () => {
  const ok = ['https://images.unsplash.com/a.jpg', 'http://x.test/a.png', '/uploads/a.jpg', 'uploads/a.jpg'];
  const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)',
    'vbscript:msgbox(1)', 'data:text/html;base64,PHNjcmlwdD4=', '//evil.test/x.png', 'file:///etc/passwd', '\u0001javascript:1'];
  for (const u of ok) assert.equal(ev(`safeUrl(${JSON.stringify(u)}, { image: true })`), u, u);
  for (const u of bad) assert.equal(ev(`safeUrl(${JSON.stringify(u)}, { image: true })`), '', u);
  assert.equal(ev(`safeUrl('data:image/png;base64,iVBORw0KGgo=', { image: true })`), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(ev(`safeUrl('data:image/png;base64,iVBORw0KGgo=', { link: true })`), '', 'data: is for images only');
  assert.equal(ev(`safeUrl('javascript:alert(1)', { fallback: '#' })`), '#');
  assert.equal(ev(`safeUrl('mailto:a@b.co', { link: true })`), 'mailto:a@b.co');
  assert.equal(ev(`safeUrl('mailto:a@b.co')`), '', 'mailto: only where a link is expected');
});

test('attribute helpers cannot be broken out of with quotes or markup', () => {
  const payload = `x" onerror="alert(1)" a="`;
  const html = ev(`attrImg(${JSON.stringify('https://a.test/' + payload)})`);
  assert.ok(!html.includes('"'), `raw quote survived: ${html}`);
  const el = w.document.createElement('div');
  el.innerHTML = `<img src="${html}">`;
  assert.equal(el.firstChild.attributes.length, 1, 'only src, no injected onerror');
  assert.equal(ev(`attrLink('javascript:alert(1)')`), '#');
  assert.equal(ev(`safeColor('red;background:url(//evil)', '#888')`), '#888');
  assert.equal(ev(`safeColor('#A61C4C', '#888')`), '#A61C4C');
});

test('act() escapes the action name and JSON arguments', () => {
  const out = ev(`act('click', 'x" onmouseover="alert(1)', ['"><img src=x onerror=alert(1)>'])`);
  const el = w.document.createElement('div');
  el.innerHTML = `<button ${out}></button>`;
  const names = [...el.firstChild.attributes].map((a) => a.name).sort();
  assert.deepEqual(names, ['data-args-click', 'data-on-click']);
});
