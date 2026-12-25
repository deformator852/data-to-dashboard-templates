import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { pack, templates } from '../pack.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

for (const name of templates) {
  test(`${name}: the release is up to date (run \`make pack\`)`, () => {
    assert.ok(read(`releases/${name}.v1.json`) === pack(name), `releases/${name}.v1.json is outdated`);
  });

  test(`${name}: has what the workflow and Vercel need`, () => {
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    const files = JSON.parse(pack(name)).files.map((f) => f.file);
    for (const file of ['package.json', 'package-lock.json', 'astro.config.mjs']) assert.ok(files.includes(file), file);
    assert.ok(!files.includes('src/data/data.json'), 'the sample data must not be packed');
    assert.equal(JSON.parse(read(`templates/${name}/src/data/data.json`)).schemaVersion, 1);
  });

  test(`${name}: is listed in the README with its link`, () => {
    assert.ok(read('README.md').includes(`/main/releases/${name}.v1.json`));
  });
}

test('every release has a template', () => {
  for (const file of readdirSync(new URL('releases/', root))) {
    assert.ok(existsSync(new URL(`templates/${file.replace(/\.v\d+\.json$/, '')}`, root)), file);
  }
});
