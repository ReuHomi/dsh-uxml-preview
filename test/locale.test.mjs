import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (id) => JSON.parse(readFileSync(new URL(`../locale/${id}.json`, import.meta.url), 'utf8'));

test('every locale has exactly the English keys', () => {
  const keys = (j) => Object.keys(j.ui).sort();
  for (const id of ['ko', 'zh', 'ja']) assert.deepEqual(keys(load(id)), keys(load('en')), id);
});
