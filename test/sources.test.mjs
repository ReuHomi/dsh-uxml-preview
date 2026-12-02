import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posix } from 'node:path';
import { loadLayoutEngine } from 'uxml-preview';
import { resolveStyle, unityRootCandidates, loadSources, expectedPath, MAX_SHEETS } from '../src/sources.js';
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
