import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posix } from 'node:path';
import { loadLayoutEngine } from 'uxml-preview';
import { resolveStyle, unityRootCandidates, loadSources, loadAssets, expectedPath, MAX_SHEETS, MAX_ASSETS } from '../src/sources.js';
import { fileAddress, parseFileAddress } from '../src/address.js';

test('resolveStyle refuses anything but relative or Unity paths to .uss', () => {
  const from = '/w/Game/Assets/UI/Menu.uxml';
  assert.deepEqual(resolveStyle('../Styles/a.uss', from, '/w/Game/'), { path: '../Styles/a.uss', baseFile: from });
  assert.deepEqual(resolveStyle('/Assets/Styles/a.uss', from, '/w/Game/'), { path: '/w/Game/Assets/Styles/a.uss' });
  assert.deepEqual(resolveStyle('project://database/Assets/Styles/a%20b.uss?fileID=7433441132597879392&guid=ab&type=3#a', from, '/w/Game/'), { path: '/w/Game/Assets/Styles/a b.uss' });
  assert.equal(resolveStyle('/Assets/Styles/a.uss', from, null), null, 'no verified Unity root');
  for (const bad of ['/etc/a.uss', 'C:/a.uss', 'file:///a.uss', 'https://x/a.uss', '..\\a.uss', 'a.uss\0', '../secret.txt', '%E0%A4%A', '']) {
    assert.equal(resolveStyle(bad, from, '/w/Game/'), null, bad);
  }
});

test('unityRootCandidates lists Assets parents nearest first', () => {
  assert.deepEqual(unityRootCandidates('/w/Assets/Game/Assets/UI/a.uxml'), ['/w/Assets/Game/', '/w/']);
  assert.deepEqual(unityRootCandidates('Assets/UI/a.uxml'), ['']);
  assert.deepEqual(unityRootCandidates('C:\\p\\Assets\\a.uxml'), ['C:/p/']);
  assert.deepEqual(unityRootCandidates('/w/ui/a.uxml'), []);
});

test('fileAddress round-trips through parseFileAddress, Windows paths included', () => {
  for (const [id, path] of [['s-1', 'C:/Users/me/My Game/Assets/a#1.uxml'], ['s 2', '/home/a/b.uxml'], ['s', 'Assets/x.uxml']]) {
    assert.deepEqual(parseFileAddress(fileAddress(id, path)), { sessionId: id, path });
  }
  assert.equal(parseFileAddress(fileAddress('s', 'C:\\a\\b.uxml')).path, 'C:/a/b.uxml');
  assert.equal(parseFileAddress('sidebar://uxml-preview'), null);
  assert.equal(parseFileAddress('dsh-resource://file/session/s/%E0'), null);
});

// A fake Host: relative paths resolve from baseFile's directory, like readBytes.
function fakeIo(files) {
  const reads = [];
  return {
    reads,
    async read(path, baseFile) {
      const full = baseFile ? posix.join(posix.dirname(baseFile), path) : path;
      reads.push(full);
      if (!(full in files)) throw new Error(`not found: ${full}`);
      return { text: files[full], path: full, version: 'v1' };
    },
    async exists(path) { return path in files; },
  };
}

test('loadSources follows Style, nested @import, and Unity paths, and leaves bad ones unresolved', async () => {
  await loadLayoutEngine();
  const io = fakeIo({
    '/w/G/ProjectSettings/ProjectVersion.txt': '',
    '/w/G/Assets/UI/Menu.uxml': `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <Style src="../Styles/Common.uss" />
  <Style src="project://database/Assets/Styles/Theme.uss?fileID=1&amp;guid=2&amp;type=3#Theme" />
  <Style src="/etc/passwd.uss" />
  <Style src="Missing.uss" />
  <ui:Button name="save" class="primary" />
</ui:UXML>`,
    '/w/G/Assets/Styles/Common.uss': '@import url("Base.uss");\n.primary { width: 10px; }',
    '/w/G/Assets/Styles/Base.uss': '.primary { height: 10px; }',
    '/w/G/Assets/Styles/Theme.uss': '.primary { color: red; }',
  });
  const out = await loadSources('/w/G/Assets/UI/Menu.uxml', io, new AbortController().signal);
  assert.equal(out.unityRoot, '/w/G/');
  assert.deepEqual(out.sheets.map(s => s.path).sort(), ['/w/G/Assets/Styles/Base.uss', '/w/G/Assets/Styles/Common.uss', '/w/G/Assets/Styles/Theme.uss']);
  assert.ok(!io.reads.some(p => p.includes('etc')), 'refused path is never read');
  assert.equal(out.resolve('Missing.uss', null), null);
});

test('loadSources stops reading after MAX_SHEETS', async () => {
  await loadLayoutEngine();
  const files = { '/w/a.uxml': `<ui:UXML xmlns:ui="UnityEngine.UIElements">${Array.from({ length: MAX_SHEETS + 3 }, (_, i) => `<Style src="s${i}.uss" />`).join('')}</ui:UXML>` };
  for (let i = 0; i < MAX_SHEETS + 3; i++) files[`/w/s${i}.uss`] = '.a{}';
  const out = await loadSources('/w/a.uxml', fakeIo(files), undefined);
  assert.equal(out.sheets.length, MAX_SHEETS);
});

test('a USS that cannot be read is reported at the path the Host would use', async () => {
  await loadLayoutEngine();
  const io = fakeIo({ '/w/G/Assets/UI/a.uxml': '<ui:UXML xmlns:ui="UnityEngine.UIElements"><Style src="../Styles/Later.uss" /><Style src="/etc/x.uss" /></ui:UXML>' });
  const out = await loadSources('/w/G/Assets/UI/a.uxml', io, undefined);
  assert.deepEqual(out.missing, ['/w/G/Assets/Styles/Later.uss'], 'refused references are not watched');
  assert.equal(expectedPath({ path: '../../../../x.uss', baseFile: '/w/a/b.uxml' }), '/x.uss');
  assert.equal(expectedPath({ path: '/w/G/Assets/a.uss' }), '/w/G/Assets/a.uss');
});

test('loadSources stops at an aborted signal', async () => {
  await loadLayoutEngine();
  const abort = new AbortController();
  const io = fakeIo({ '/w/a.uxml': '<ui:UXML xmlns:ui="UnityEngine.UIElements"><Style src="a.uss" /></ui:UXML>', '/w/a.uss': '' });
  const read = io.read;
  io.read = async (...args) => { const out = await read(...args); abort.abort(); return out; };
  await assert.rejects(loadSources('/w/a.uxml', io, abort.signal), { name: 'AbortError' });
});

test('missing references use the same read budget', async () => {
  await loadLayoutEngine();
  const io = fakeIo({ '/w/a.uxml': `<ui:UXML xmlns:ui="UnityEngine.UIElements">${Array.from({ length: 30 }, (_, i) => `<Style src="gone${i}.uss" />`).join('')}</ui:UXML>` });
  await loadSources('/w/a.uxml', io, undefined);
  assert.equal(io.reads.length, 1 + MAX_SHEETS);
});

// Issue #1 regressions.
const entry1 = '/workspace/Game/Assets/UI/Main.uxml';
const uxml1 = (styles) => `<ui:UXML xmlns:ui="UnityEngine.UIElements">${styles}<ui:Button name="save" /></ui:UXML>`;

test('a repeated Style link uses one read and stays resolved', async () => {
  const { parse } = await import('uxml-preview');
  const source = uxml1('<Style src="Common.uss" />'.repeat(MAX_SHEETS + 1));
  let reads = 0;
  const loaded = await loadSources(entry1, {
    async read(path) {
      if (path === entry1) return { path, text: source, version: 'v1' };
      reads += 1;
      return { path: '/workspace/Game/Assets/UI/Common.uss', text: 'Button { width: 10px; }', version: 'v1' };
    },
    async exists() { return false; },
  });
  const doc = parse(source, undefined, { resolveImport: loaded.resolve });
  // The engine lists each <Style> tag; the loader's own list names each file once.
  assert.deepEqual({ reads, sheets: loaded.sheets.length, unresolved: doc.warnings.filter(w => w.kind === 'import-unresolved').length },
    { reads: 1, sheets: 1, unresolved: 0 });
});

test('loadSources rechecks an unverified Unity root, then reuses the verified root', async () => {
  const marker = '/workspace/Game/ProjectSettings/ProjectVersion.txt';
  const files = { [entry1]: uxml1('') };
  const io = fakeIo(files);
  const probes = [];
  io.exists = async (path) => { probes.push(path); return path in files; };
  assert.equal((await loadSources(entry1, io)).unityRoot, null);
  files[marker] = '';
  assert.equal((await loadSources(entry1, io)).unityRoot, '/workspace/Game/');
  assert.deepEqual(probes, [marker, marker]);
  assert.equal((await loadSources(entry1, io)).unityRoot, '/workspace/Game/');
  assert.deepEqual(probes, [marker, marker], 'the cached load does not probe again');
});

test('a missing sheet is watched at the normalized path reported by IO', async () => {
  const fromHost = '/workspace/Game/Assets/Resolved/Common.uss';
  const source = uxml1('<Style src="Styles//../Common.uss" />');
  const loaded = await loadSources(entry1, {
    async read(path) {
      if (path === entry1) return { path, text: source, version: 'v1' };
      throw Object.assign(new Error('not found'), { missingPath: fromHost });
    },
    async exists() { return false; },
  });
  assert.deepEqual(loaded.missing, [fromHost]);
  assert.equal(expectedPath({ path: 'Styles//../Common.uss', baseFile: entry1 }), '/workspace/Game/Assets/UI/Common.uss', 'the fallback collapses empty segments');
});

test('sheet reads ask for confinement; a refused or outside sheet is neither applied nor watched', async () => {
  const source = uxml1('<Style src="Ok.uss" /><Style src="../../../../Out.uss" /><Style src="../../../../Gone.uss" />');
  const confined = [];
  const loaded = await loadSources(entry1, {
    async read(path, baseFile, signal, confine) {
      if (path === entry1) return { path, text: source, version: 'v1' };
      confined.push(confine);
      if (path === 'Ok.uss') return { path: '/workspace/Game/Assets/UI/Ok.uss', text: '', version: 'v1' };
      if (path.endsWith('Out.uss')) throw Object.assign(new Error('outside'), { refused: true });
      throw new Error('not found');
    },
    async exists() { return false; },
    async inWorkspace(path) { return path.startsWith('/workspace/'); },
  });
  assert.deepEqual(confined, [true, true, true]);
  assert.deepEqual(loaded.sheets.map(s => s.path), ['/workspace/Game/Assets/UI/Ok.uss']);
  assert.deepEqual(loaded.missing, [], '/Gone.uss is outside the workspace, so it is not watched');
});

test('loadAssets reads url() images by project path, then each folder, and leaves resource() alone', async () => {
  const files = { '/w/Assets/UI/icon.svg': '<svg/>', '/w/Assets/Styles/bg.png': 'png', '/w/Assets/Art/a.png': 'png' };
  const reads = [];
  const io = {
    async bytes(path, baseFile) {
      const full = baseFile ? posix.join(posix.dirname(baseFile), path) : path;
      reads.push(full);
      if (full === '/w/Assets/Out/x.png') throw Object.assign(new Error('outside'), { refused: true });
      if (!(full in files)) throw new Error(`not found: ${full}`);
      return { data: new TextEncoder().encode(files[full]), path: full, version: 'v1' };
    },
  };
  const src = { entry: { path: '/w/Assets/UI/Menu.uxml' }, sheets: [{ path: '/w/Assets/Styles/menu.uss' }], unityRoot: '/w/' };
  const { files: found, missing } = await loadAssets([
    { path: 'icon.svg', form: 'url' }, // next to the UXML
    { path: 'bg.png', form: 'url' }, // next to the USS only
    { path: 'project://database/Assets/Art/a.png?fileID=1&guid=2&type=3#a', form: 'url' },
    { path: 'gone.png', form: 'url' },
    { path: '../Out/x.png', form: 'url' },
    { path: 'icons/play', form: 'resource' },
    { path: 'notes.txt', form: 'url' },
  ], src, io);
  assert.deepEqual([...found.keys()].map(k => k.split('\0')[1]), ['icon.svg', 'bg.png', 'project://database/Assets/Art/a.png?fileID=1&guid=2&type=3#a']);
  assert.deepEqual(missing, ['/w/Assets/UI/gone.png'], 'watch the first place looked; never a refused path');
  assert.equal(reads.length, 7);
});

test('loadAssets stops reading after MAX_ASSETS', async () => {
  let reads = 0;
  const io = { async bytes() { reads++; throw new Error('missing'); } };
  const refs = Array.from({ length: MAX_ASSETS + 5 }, (_, i) => ({ path: `/Assets/${i}.png`, form: 'url' }));
  await loadAssets(refs, { entry: { path: '/w/Assets/a.uxml' }, sheets: [], unityRoot: '/w/' }, io);
  assert.equal(reads, MAX_ASSETS);
});

test('loadAssets reads fonts only for font references, and images only for image references', async () => {
  const reads = [];
  const io = { async bytes(path, baseFile) { const full = posix.join(posix.dirname(baseFile), path); reads.push(full); return { data: new Uint8Array(1), path: full, version: 'v1' }; } };
  const src = { entry: { path: '/w/Assets/UI/a.uxml' }, sheets: [], unityRoot: '/w/' };
  const { files } = await loadAssets([
    { path: 'f.ttf', form: 'url', role: 'font' }, { path: 'g.png', form: 'url', role: 'font' }, { path: 'h.ttf', form: 'url', role: 'image' },
  ], src, io);
  assert.deepEqual([...files.keys()].map(k => k.split('\0')[1]), ['f.ttf']);
  assert.deepEqual(reads, ['/w/Assets/UI/f.ttf']);
});