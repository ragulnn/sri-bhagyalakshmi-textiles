import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { read } from './helpers/loadPage.mjs';

/**
 * Static guard for the Content-Security-Policy. If someone adds an inline script, an inline event handler,
 * a CDN script or eval back into the page, these fail, long before a browser starts blocking it.
 */
const html = read('index.html');
const jsFiles = fs.readdirSync(path.resolve('js')).filter((f) => f.endsWith('.js'));
const js = Object.fromEntries(jsFiles.map((f) => [f, read(`js/${f}`)]));
const allCode = Object.values(js).join('\n');
const css = read('css/custom.css');

test('index.html has no inline <script> code and no <style> elements', () => {
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    assert.match(m[1], /\ssrc="/, 'every <script> must load a file');
    assert.equal(m[2].trim(), '', 'a <script src> must be empty');
  }
  assert.ok(!/<style\b/i.test(html), 'styles live in css/custom.css and the compiled stylesheet');
});

test('no script comes from another origin', () => {
  for (const m of html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)) assert.ok(m[1].startsWith('/'), `external script: ${m[1]}`);
  assert.ok(!/cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|unpkg|esm\.sh/.test(html + allCode));
});

test('stylesheets are same-origin, except Google Fonts', () => {
  for (const m of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
    const href = /href="([^"]+)"/.exec(m[0])[1];
    assert.ok(href.startsWith('/') || href.startsWith('https://fonts.googleapis.com/'), href);
  }
});

test('no inline event-handler attributes, in the HTML or in the templates the scripts generate', () => {
  const re = /\bon(?:click|dblclick|change|input|submit|keydown|keyup|keypress|mousemove|mouseover|mouseout|mouseenter|mouseleave|focus|blur|load|error|touchstart|touchend|scroll|wheel)\s*=\s*["'`$]/gi;
  assert.deepEqual(html.match(re) || [], []);
  for (const [f, code] of Object.entries(js)) assert.deepEqual(code.match(re) || [], [], f);
});

test('nothing evaluates strings as code', () => {
  for (const [f, code] of Object.entries(js)) {
    assert.ok(!/\beval\s*\(/.test(code), `${f}: eval`);
    assert.ok(!/new\s+Function\s*\(/.test(code), `${f}: new Function`);
    assert.ok(!/set(?:Timeout|Interval)\(\s*['"`]/.test(code), `${f}: string timer`);
    assert.ok(!/document\.write\s*\(/.test(code), `${f}: document.write`);
    assert.ok(!/setAttribute\(\s*['"]on/i.test(code), `${f}: setAttribute('on…')`);
    assert.ok(!/javascript:/i.test(code + html), `${f}: javascript: URL`);
    assert.ok(!/createElement\(\s*['"]style['"]/.test(code), `${f}: runtime <style> (blocked by style-src)`);
  }
});

test('every JavaScript file parses (catches a template rewrite that broke a string)', async () => {
  const { default: vm } = await import('node:vm');
  for (const [f, code] of Object.entries(js)) assert.doesNotThrow(() => new vm.Script(code, { filename: f }), f);
});

/* ------------------------------------------------------------ the allowlist */

const allowed = new Set(JSON.parse(/new Set\((\[[\s\S]*?\])\)/.exec(js['actions.js'])[1]));

test('every action the page can trigger is on the dispatcher allowlist', () => {
  const used = new Set();
  for (const m of html.matchAll(/data-on-[a-z]+="([A-Za-z_]\w*)"/g)) used.add(m[1]);
  for (const m of allCode.matchAll(/act\(\s*'[a-z]+'\s*,\s*'([A-Za-z_]\w*)'/g)) used.add(m[1]);
  for (const m of css.matchAll(/data-on-[a-z]+="([A-Za-z_]\w*)"/g)) used.add(m[1]);
  assert.ok(used.size > 40, `found ${used.size} actions`);
  assert.deepEqual([...used].filter((n) => !allowed.has(n)), [], 'used but not allowlisted (would be silently ignored)');
});

test('every allowlisted name is a real function, and nothing dangerous is allowlisted', () => {
  for (const name of allowed) {
    assert.ok(new RegExp(`function\\s+${name}\\s*\\(`).test(allCode), `${name} is not defined as a function`);
    assert.ok(!['eval', 'alert', 'Function', 'constructor', 'setTimeout', 'setInterval', 'open', 'fetch'].includes(name), name);
  }
});

test('the dispatcher never evaluates text or reads an arbitrary global', () => {
  const src = js['actions.js'];
  assert.ok(!/eval|new Function|\[\s*name\s*\]\s*\(|innerHTML|document\.write/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
  assert.match(src, /ALLOWED\.has\(name\)/);
});

/* --------------------------------------------------------------- the policy */

const conf = fs.readFileSync(path.resolve('default.conf.template'), 'utf8');
const policy = /map "\$\{CSP_REPORT_ONLY\}" \$csp_enforced \{\s*default "([^"]+)"/.exec(conf)[1];
const directive = (n) => new RegExp(`(?:^|; )${n} ([^;]+)`).exec(policy)?.[1];

test('the policy has no unsafe-inline or unsafe-eval for scripts, and only this origin may serve them', () => {
  assert.equal(directive('script-src'), "'self'");
  assert.equal(directive('script-src-attr'), "'none'");
  assert.ok(!/unsafe-eval/.test(policy), 'no unsafe-eval anywhere');
  assert.ok(!/script-src[^;]*unsafe-inline/.test(policy));
  assert.ok(!/https?:\/\/(?!fonts\.(googleapis|gstatic)\.com)[a-z]/.test(policy.replace(/img-src[^;]*/, '')), 'only Google Fonts is allowed off-origin (besides images)');
});

test('the policy blocks plugins, framing, base-tag and form hijacking, and limits network calls to this origin', () => {
  assert.equal(directive('object-src'), "'none'");
  assert.equal(directive('frame-ancestors'), "'none'");
  assert.equal(directive('base-uri'), "'self'");
  assert.equal(directive('form-action'), "'self'");
  assert.equal(directive('connect-src'), "'self'");
  assert.equal(directive('style-src'), "'self' https://fonts.googleapis.com", 'no unsafe-inline for <style> elements');
});

test('report-only mode switches the same policy to a report-only header', () => {
  assert.match(conf, /map "\$\{CSP_REPORT_ONLY\}" \$csp_report_only \{\s*default "";\s*"true"\s+"[^"]+";/);
  assert.match(conf, /add_header Content-Security-Policy-Report-Only \$csp_report_only always;/);
});

test('REGRESSION: templates never emit the unscoped data-args/data-stop/data-prevent (they collide when an element has two handlers)', () => {
  assert.ok(!/data-args\s*=|data-stop\s*=|data-prevent\s*=/.test(html + allCode.replace(/data-args-\$\{type\}/g, '')));
});

test('REGRESSION: a handler is never rewritten inside a quoted selector string', () => {
  assert.ok(!/['"][^'"\n]*\$\{act\([^'"\n]*['"]/.test(allCode.split('\n').filter((ln) => /querySelector|closest\(|matches\(/.test(ln)).join('\n')));
  assert.match(allCode, /querySelectorAll\('button\[data-on-click="toggleCartDrawer"\]'\)/);
  assert.ok(css.includes('#stickyNav button[data-on-click="toggleCartDrawer"]'));
});


test('the policy has no wildcard sources: no bare *, no scheme-only https:/http: source, in any directive', () => {
  for (const m of policy.matchAll(/(?:^|; )([a-z-]+) ([^;]+)/g)) {
    for (const src of m[2].split(/\s+/)) {
      assert.ok(src !== '*' && !/^\*\./.test(src), `${m[1]}: wildcard source ${src}`);
      assert.ok(!/^https?:$/.test(src), `${m[1]}: scheme-wide source ${src}`);
    }
  }
  assert.match(directive('img-src'), /^'self' data: blob: https:\/\/lh3\.googleusercontent\.com https:\/\/images\.unsplash\.com$/);
});

test('every off-origin <script>/<link> either has SRI + crossorigin or is the dynamic Google Fonts stylesheet', () => {
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const tag = m[0];
    const url = /(?:src|href)="(https?:\/\/[^"]+)"/.exec(tag)?.[1];
    if (!url || /rel="preconnect"/.test(tag) || /rel="icon"/.test(tag)) continue;
    if (url.startsWith('https://fonts.googleapis.com/')) { assert.match(tag, /crossorigin="anonymous"/, 'fonts CSS is fetched in CORS mode'); continue; }
    assert.match(tag, /integrity="sha(?:256|384|512)-[A-Za-z0-9+/=]+"/, `${url} needs integrity`);
    assert.match(tag, /crossorigin="anonymous"/, `${url} needs crossorigin`);
  }
});

test('no sensitive developer comments remain in the source files', () => {
  const bad = /(?:<!--|\/\*|(?:^|\s)\/\/)[^\n]*\b(?:TODO|FIXME|HACK|XXX|password|secret|token|debug|MFA|TOTP|admin)\b/i;
  const sources = { 'index.html': html, ...Object.fromEntries(Object.entries(js).map(([f, c]) => [`js/${f}`, c])), 'css/custom.css': css };
  for (const [f, text] of Object.entries(sources)) {
    const hits = text.split('\n').filter((l) => bad.test(l) && !/https?:\/\//.test(l.split(/\/\/|<!--/)[0] + ''));
    assert.deepEqual(hits.filter((l) => /^\s*(?:\/\/|\/\*|\*|<!--)/.test(l)), [], f);
  }
});
