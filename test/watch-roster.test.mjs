import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWatchRoster } from '../src/watch-roster.js';

test('changing the approved USS list retires old watches and preserves the root', () => {
  const changes = [], watches = new Map();
  const roster = createWatchRoster((file, signal, notify) => watches.set(file,{signal,notify}), file => changes.push(file));
  roster.replace(['screen.uxml','a.uss']);
  const root = watches.get('screen.uxml');
  const old = watches.get('a.uss');
  roster.replace(['screen.uxml','b.uss','b.uss']);
  assert.strictEqual(root,watches.get('screen.uxml'));
  assert.equal(old.signal.aborted,true);
  old.notify();
  watches.get('b.uss').notify();
  assert.deepEqual(changes,['b.uss']);
  roster.dispose();
  assert.equal(root.signal.aborted,true);
  assert.equal(watches.get('b.uss').signal.aborted,true);
  watches.get('b.uss').notify();
  roster.replace(['c.uss']);
  assert.equal(watches.has('c.uss'),false);
  assert.deepEqual(changes,['b.uss']);
});
