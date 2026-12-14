import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { loadLayoutEngine, isLayoutEngineReady, parse } from 'uxml-preview';
import { readyEngine, renderSource, hit, svgAsset } from '../src/engine.js';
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

test('Loadout renders through the adapter, resolves hits and cleans up', async () => {
  const read = file => readFileSync(new URL(`../examples/loadout/${file}`, import.meta.url), 'utf8');
  const entryFile = 'Loadout.uxml';
  const source = read(entryFile);
  const uss = read('Loadout.uss');
  const imports = [], assets = [];
  await readyEngine();
  const window = new Window();
  try {
    const paint = window.document.createElement('div');
    window.document.body.append(paint);
    const view = renderSource({
      source, entryFile, theme: 'runtime', size: { width: 1920, height: 1080 },
      resolveImport(file) { imports.push(file); return file === 'Loadout.uss' ? uss : null; },
      resolveAsset(path, form) { assets.push([path, form]); return path === 'brand.svg' ? svgAsset(read(path)) : null; },
    }, paint);
    try {
      assert.deepEqual(imports, ['Loadout.uss']);
      assert.deepEqual(assets, [['brand.svg', 'url']]);
      assert.deepEqual(view.warnings, []); // gap, box-shadow and an SVG Image draw without a warning on 0.9.0
      assert.deepEqual(view.assets, []);
      const brand = [...view.nodes.values()].find(node => node.target === 'Image');
      assert.match(view.elementOf(brand.id).outerHTML, /data:image\/svg\+xml/);
      assert.ok(view.nodes instanceof Map);
      const equip = [...view.nodes.values()].find(node => node.target === 'Button#equip-button');
      assert.ok(equip, 'expected a rendered Button#equip-button');
      assert.equal(typeof equip.id, 'string');
      assert.equal(view.nodes.get(equip.id), equip);
      const el = view.elementOf(equip.id);
      assert.ok(el && paint.contains(el));
      const path = [];
      for (let current = el; current; current = current.parentElement) {
        path.push(current);
        if (current === paint) break;
      }
      assert.equal(hit({ composedPath: () => path }, paint, view.nodes), equip);
    } finally {
      view.dispose();
    }
    assert.equal(paint.childNodes.length, 0);
  } finally {
    await window.happyDOM.close();
  }
});
