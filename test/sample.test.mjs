import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLayoutEngine, isLayoutEngineReady, parse } from 'uxml-preview';
const contents = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('pinned npm Yoga initializes in Node and the sample has one parsed USS sheet', async () => {
  await loadLayoutEngine();
  assert.equal(isLayoutEngineReady(), true);
  const doc = parse(contents('sample.uxml'), undefined, {
    resolveImport(url, from) { return url === 'sample.uss' && from === null ? contents(url) : null; },
  });
  assert.equal(doc.sheets.length, 1);
  assert.deepEqual(doc.warnings, []);
  assert.ok(doc.root.children.length);
});
