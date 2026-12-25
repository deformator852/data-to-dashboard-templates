// Packs templates into single JSON files that the n8n workflow downloads.
// Usage: node pack.mjs [name ...]   → releases/<name>.v1.json, all templates by default
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = import.meta.dirname;
const INCLUDE = ['package.json', 'package-lock.json', 'astro.config.mjs', 'tsconfig.json', 'src', 'public'];
// The workflow supplies data.json itself.
const EXCLUDE = new Set(['src/data/data.json']);

export const templates = readdirSync(join(dir, 'templates'), { withFileTypes: true })
  .filter((e) => e.isDirectory()).map((e) => e.name).sort();

export function pack(name) {
  const root = join(dir, 'templates', name);
  const entries = new Set(readdirSync(root));
  const files = INCLUDE.filter((p) => entries.has(p))
    .flatMap((p) => {
      const full = join(root, p);
      return /\.\w+$/.test(p)
        ? [full]
        : readdirSync(full, { recursive: true, withFileTypes: true })
            .filter((e) => e.isFile())
            .map((e) => join(e.parentPath, e.name));
    })
    .map((full) => ({ file: relative(root, full), full }))
    .filter(({ file }) => !EXCLUDE.has(file))
    .sort((a, b) => (a.file < b.file ? -1 : 1))
    .map(({ file, full }) => {
      const bytes = readFileSync(full);
      const text = bytes.toString('utf8');
      return Buffer.from(text).equals(bytes)
        ? { file, data: text }
        : { file, data: bytes.toString('base64'), encoding: 'base64' };
    });
  return JSON.stringify({ format: 1, name, schemaVersion: 1, files }) + '\n';
}

if (process.argv[1] === import.meta.filename) {
  const names = process.argv.slice(2);
  const unknown = names.filter((n) => !templates.includes(n));
  if (unknown.length) throw new Error(`No such template: ${unknown.join(', ')}. Available: ${templates.join(', ')}`);
  mkdirSync(join(dir, 'releases'), { recursive: true });
  for (const name of names.length ? names : templates) {
    writeFileSync(join(dir, 'releases', `${name}.v1.json`), pack(name));
    console.log(`releases/${name}.v1.json`);
  }
}
