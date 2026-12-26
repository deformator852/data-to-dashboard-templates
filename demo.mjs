// Builds every template with the same synthetic data into dist/, with a page that links to them.
// Usage: node demo.mjs [--serve]   BASE_PATH sets the address of the site when it is not the root of the domain.
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { templates } from './pack.mjs';

const dir = import.meta.dirname;
const out = join(dir, 'dist');
const base = `${process.env.BASE_PATH ?? ''}/`;
const data = readFileSync(join(dir, 'templates/dashboard/test/data/large.json'), 'utf8');

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const name of templates) {
  const root = join(dir, 'templates', name);
  if (!existsSync(join(root, 'node_modules'))) spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  const built = join(root, '.astro/demo'); // Astro finds its packages only from inside the project
  const { build } = await import(pathToFileURL(join(root, 'node_modules/astro/dist/core/index.js')));
  await build({
    root,
    base: `${base}${name}/`,
    outDir: built,
    logLevel: 'error',
    vite: { plugins: [{ name: 'demo-data', enforce: 'pre', load: (id) => (id.endsWith('/src/data/data.json') ? data : undefined) }] },
  });
  renameSync(built, join(out, name));
  console.log(`built ${name}`);
}

const RELEASES = 'https://raw.githubusercontent.com/deformator852/data-to-dashboard-templates/main/releases/';
const ABOUT = {
  dashboard: 'An overview at a glance: key numbers, charts, filters and a table.',
  report: 'A page to read, print or save as a PDF.',
  explorer: 'Search, filters with counts, and a card for every record.',
};
writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex, nofollow">
<title>Dashboard templates</title>
<style>:root{color-scheme:light dark}body{max-width:40rem;margin:3rem auto;padding:0 1rem;font:1.0625rem/1.5 system-ui,sans-serif}li{margin:1rem 0}a{font-weight:600}code{font-size:.8125rem;overflow-wrap:anywhere}</style></head>
<body><h1>Dashboard templates</h1><p>The same 5,000 synthetic sales orders in every template. To use a template, copy the link below its name into <code>templateUrl</code> in the Settings node of the workflow.</p>
<ul>${templates.map((t) => `<li><a href="${base}${t}/">${t}</a><br>${ABOUT[t] ?? ''}<br><code>${RELEASES}${t}.v1.json</code></li>`).join('')}</ul></body></html>
`);

if (process.argv.includes('--serve')) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
  createServer((req, res) => {
    // URL removes "..", so a request cannot leave dist/.
    let file = join(out, new URL(req.url, 'http://localhost').pathname.replace(base, '/'));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end('Not found');
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  }).listen(4300, '127.0.0.1', () => console.log(`Open http://localhost:4300${base}  Stop with Ctrl+C.`));
}
