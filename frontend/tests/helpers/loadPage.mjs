import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/**
 * Loads the real index.html and its real scripts in jsdom, in the same order the browser runs them
 * (deferred scripts run in document order). jsdom does not implement a few browser APIs the page uses,
 * so minimal stand-ins are provided; they do nothing the tests depend on.
 */
export function loadPage({ scripts = true, beforeScripts } = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String(e.detail || e.message || e)));
  vc.on('error', (...a) => errors.push(a.join(' ')));

  const dom = new JSDOM(read('index.html'), { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.addEventListener('error', (e) => errors.push(`${e.message} @ ${e.filename}:${e.lineno}`));
  w.matchMedia = w.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  for (const k of ['IntersectionObserver', 'ResizeObserver']) w[k] = w[k] || class { observe() {} unobserve() {} disconnect() {} };
  w.fetch = w.fetch || (() => Promise.resolve({ ok: false, json: async () => null })); // the page asks the API for settings; offline is fine
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.requestAnimationFrame = w.requestAnimationFrame || ((f) => setTimeout(f, 0));
  beforeScripts?.(w);

  if (scripts) {
    // the page's scripts, in the order index.html lists them (jsdom is not asked to fetch them itself)
    const order = [...read('index.html').matchAll(/<script[^>]*\ssrc="([^"]+)"[^>]*>/g)].map((m) => m[1]);
    for (const src of order) {
      const file = src.startsWith('/vendor/') ? path.join('node_modules/animejs/lib', path.basename(src)) : src.replace(/^\//, '');
      // A real <script> element, so top-level `let`/`const` are shared between files exactly as in a browser.
      const el = w.document.createElement('script');
      el.textContent = read(file);
      w.document.body.appendChild(el);
    }
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    w.dispatchEvent(new w.Event('load'));
  }
  return { window: w, document: w.document, errors, dom };
}
