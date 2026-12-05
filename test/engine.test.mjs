import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLayoutEngine, parse } from 'uxml-preview';
import { readyEngine, lineStarts, lineAt, indexNodes, normalizeWarnings } from '../src/engine.js';
const contents = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('readyEngine annotates a failed load and retries with the real loader', async () => {
  const failure = new Error('layout unavailable');
  const rejected = readyEngine(() => Promise.reject(failure));
  await assert.rejects(rejected, { message: 'layout unavailable', engineInit: true });
  const retry = readyEngine();
  assert.notEqual(retry, rejected);
  assert.equal(readyEngine(), retry);
  await retry;
});

test('lineAt matches a naive newline count at every offset', () => {
  const text = 'a\nbc\n\nd\r\ne';
  const starts = lineStarts(text);
  for (let i = 0; i <= text.length; i++) assert.equal(lineAt(starts, i), text.slice(0, i).split('\n').length, `offset ${i}`);
});

test('indexNodes keeps document order, lines, classes and depth', async () => {
  await loadLayoutEngine();
  const doc = parse(contents('sample.uxml'), undefined, { resolveImport: () => contents('sample.uss') });
  const styleTag = doc.root.children.find(n => n.name.local === 'Style').id;
  const all = { has: id => id !== styleTag }; // render() never paints <Style>
  const nodes = [...indexNodes(doc, all).values()];
  assert.deepEqual(nodes.map(n => [n.target, n.line, n.depth]), [
    ['VisualElement#settings', 3, 0], ['VisualElement#card', 4, 1], ['Label#title', 5, 2],
    ['Label#subtitle', 6, 2], ['Toggle#high-contrast', 7, 2], ['Button#save-button', 8, 2],
  ]);
  assert.deepEqual(nodes.at(-1).classes, ['primary-action']);
  // An unrendered parent does not add indentation.
  const card = nodes[1].id;
  assert.equal(typeof card, 'string');
  assert.equal('nodeId' in nodes[1], false);
  const without = [...indexNodes(doc, { has: id => String(id) !== card && id !== styleTag }).values()];
  assert.equal(without.find(n => n.target === 'Label#title').depth, 1);
});

test('normalizeWarnings keeps kind and USS file:line, and dedupes exact repeats only', async () => {
  await loadLayoutEngine();
  // Two separate defects on line 2 must both survive; a repeated list must not add more.
  const uss = '.a { color: red; }\n.b { color red } .c { color red }\n';
  const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Style src="x.uss" /><ui:VisualElement class="b" /></ui:UXML>', undefined, { resolveImport: () => uss });
  const onLine2 = doc.warnings.filter(w => w.at?.in === 'uss');
  assert.equal(onLine2.length, 2, JSON.stringify(doc.warnings));
  const out = normalizeWarnings([[doc, doc.warnings], [doc, doc.warnings]], 'x.uxml');
  assert.equal(out.length, doc.warnings.length);
  assert.deepEqual(out.filter(w => w.line === 2).map(w => [w.kind, w.file]), [['malformed', 'x.uss'], ['malformed', 'x.uss']]);
  // A warning from another UXML gets its file name, not a line counted in the entry file.
  const [foreign] = normalizeWarnings([[doc, [{ kind: 'malformed', message: 'm', sourceDocument: 'other.uxml', at: { in: 'uxml', span: { start: 40, end: 41 } } }]]], 'x.uxml');
  assert.deepEqual([foreign.file, foreign.line], ['other.uxml', null]);
});
