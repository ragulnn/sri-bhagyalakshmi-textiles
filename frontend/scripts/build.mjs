// Builds the deployable site into dist/:
//   - compiles Tailwind (no more in-browser compiler, so the CSP needs no 'unsafe-eval')
//   - copies the page, its scripts and styles
//   - copies Anime.js from node_modules (self-hosted instead of loaded from a CDN)
//   - strips every comment from the shipped HTML, CSS and JS (no developer notes reach the browser)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const rel = (...p) => path.join(root, ...p);

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'css'), { recursive: true });
fs.mkdirSync(path.join(dist, 'js'), { recursive: true });
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });

execFileSync(
  process.execPath,
  [rel('node_modules/tailwindcss/lib/cli.js'), '-c', rel('tailwind.config.cjs'), '-i', rel('css/tailwind.input.css'), '-o', path.join(dist, 'tailwind.css'), '--minify'],
  { stdio: 'inherit', cwd: root }
);

for (const f of ['index.html', 'favicon.svg', 'sbt-logo.png']) fs.copyFileSync(rel(f), path.join(dist, f));
fs.copyFileSync(rel('css/custom.css'), path.join(dist, 'css/custom.css'));
for (const f of fs.readdirSync(rel('js'))) fs.copyFileSync(rel('js', f), path.join(dist, 'js', f));
fs.copyFileSync(rel('node_modules/animejs/lib/anime.min.js'), path.join(dist, 'vendor/anime.min.js'));

// Developer comments never ship: they are useful in the repo but are information disclosure in production.
// esbuild only drops comments here (no minify, no renaming), so the page behaves exactly as before.
const stripHtml = (t) => t.replace(/<!--(?!\[if)[\s\S]*?-->/g, '').replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n');
const rewrite = (file, fn) => fs.writeFileSync(path.join(dist, file), fn(fs.readFileSync(path.join(dist, file), 'utf8')));
rewrite('index.html', stripHtml);
rewrite('css/custom.css', (t) => transformSync(t, { loader: 'css', legalComments: 'none' }).code);
for (const f of fs.readdirSync(path.join(dist, 'js'))) {
  rewrite(`js/${f}`, (t) => transformSync(t, { loader: 'js', legalComments: 'none', target: 'es2020' }).code);
}

const kb = (f) => (fs.statSync(path.join(dist, f)).size / 1024).toFixed(1) + ' KB';
console.log(`Built dist/: index.html ${kb('index.html')}, tailwind.css ${kb('tailwind.css')}, app.js ${kb('js/app.js')}`);
