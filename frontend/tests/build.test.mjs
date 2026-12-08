import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'pipe' });
const dist = (...p) => path.join(root, 'dist', ...p);
const html = fs.readFileSync(dist('index.html'), 'utf8');

test('the build produces a self-contained site: every local script and stylesheet the page references exists', () => {
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*\s(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 7);
  for (const r of refs) assert.ok(fs.existsSync(dist(r)), `missing from dist: ${r}`);
});

test('the compiled stylesheet contains the brand colours, arbitrary values and responsive variants the page uses', () => {
  const css = fs.readFileSync(dist('tailwind.css'), 'utf8');
  for (const needle of ['.bg-sindoor-700', '.border-zari-400', '.shadow-editorial', '.font-serif', '.md\\:hidden', '.hover\\:bg-white', '.\\!w-auto', '.text-\\[10px\\]']) {
    assert.ok(css.includes(needle), `missing ${needle}`);
  }
  assert.ok(css.length > 20_000, 'a real utility sheet, not an empty file');
});

test('every utility class the scripts and page use that Tailwind defines is compiled in (no runtime compiler is left to fill gaps)', () => {
  const css = fs.readFileSync(dist('tailwind.css'), 'utf8');
  const source = html + fs.readFileSync(dist('js/app.js'), 'utf8');
  const esc = (t) => t.replace(/([:/\[\]\.%#!])/g, '\\$1');
  // classes the page really applies and that exist in Tailwind v3 with this config
  for (const cls of ['flex', 'grid', 'hidden', 'fixed', 'rounded-full', 'bg-white', 'text-white', 'opacity-40', 'cursor-not-allowed', 'sm:w-12', 'backdrop-blur-md', 'bg-stone-900/25']) {
    if (source.includes(cls)) assert.ok(css.includes('.' + esc(cls)), `${cls} is used but not compiled`);
  }
});

test('nothing in the built site loads from a CDN, and Anime.js is self-hosted', () => {
  assert.ok(!/cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com/.test(html));
  assert.ok(fs.statSync(dist('vendor/anime.min.js')).size > 5_000);
  assert.match(fs.readFileSync(dist('vendor/anime.min.js'), 'utf8').slice(0, 400), /anime/i);
});

test('the built page is the source page with comments removed (nothing else changes)', () => {
  const norm = (h) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
  assert.equal(norm(html), norm(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
});


test('the built site carries no comments (HTML, CSS or the app scripts) and still parses', async () => {
  const { default: vm } = await import('node:vm');
  assert.ok(!/<!--/.test(html), 'HTML comments stripped');
  assert.ok(!/\/\*/.test(fs.readFileSync(dist('css/custom.css'), 'utf8')), 'CSS comments stripped');
  for (const f of fs.readdirSync(dist('js'))) {
    const code = fs.readFileSync(dist('js', f), 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: f }), f);
    const commentLines = code.split('\n').filter((l) => /^\s*(?:\/\/|\/\*)/.test(l));
    assert.deepEqual(commentLines, [], `${f}: comment lines left in the build`);
  }
});
