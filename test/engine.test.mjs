import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLayoutEngine, parse } from 'uxml-preview';
import { readyEngine, lineStarts, lineAt, indexNodes, normalizeWarnings, unresolvedAssets, svgAsset } from '../src/engine.js';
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

test('unresolvedAssets lists each placeholder image once, as written', () => {
  const w = (path, form, role) => ({ kind: 'asset-unresolved', message: 'm', subject: { kind: 'asset', path, form, ...role && { role } } });
  assert.deepEqual(unresolvedAssets([w('a.png', 'url'), { kind: 'malformed', message: 'x' }, w('a.png', 'url'), w('a', 'resource'), w('f.ttf', 'url', 'font')]),
    [{ path: 'a.png', form: 'url', role: 'image' }, { path: 'a', form: 'resource', role: 'image' }, { path: 'f.ttf', form: 'url', role: 'font' }]);
});

test('svgAsset drops design-tool rendering hints and still refuses scripts', () => {
  const hinted = '<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="geometricPrecision" text-rendering=\'geometricPrecision\' image-rendering="optimizeQuality" viewBox="0 0 10 10"><path fill="#4D6BFE" d="M0 0h10v10H0z"/></svg>';
  assert.equal(svgAsset(hinted).ok, true);
  assert.equal(svgAsset('<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><script>alert(1)</script></svg>').ok, false);
});
