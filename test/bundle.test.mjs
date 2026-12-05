import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('browser bundle registers a DSH client factory', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const manifest = JSON.parse(read('../package.json'));
  const modules = [];
  runInNewContext(read('../lib/client.js'), {
    performance,
    window: { __ModuleLoader__: { load: entry => modules.push(entry) } },
  }, { filename: 'lib/client.js' });
  assert.equal(modules.length, 1);
  const [{ id, factory }] = modules;
  assert.equal(id, manifest.name);
  const { inject, apply } = factory(name => {
    assert.equal(name, 'react');
    return {};
  });
  assert.ok(Array.isArray(inject) && inject.length > 0);
  assert.equal(typeof apply, 'function');
});
