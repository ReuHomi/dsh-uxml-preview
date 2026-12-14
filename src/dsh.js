// Every DSH 0.2.2 / 0.3.0 touchpoint lives here: registrations, the file Remote, and
// resource watches. A DSH upgrade should change this file and address.js only.
import React from 'react';
import { MountedPreview } from './client.js';
import { FilePicker } from './picker.js';
import { fileAddress, parseFileAddress, isUxml, basename } from './address.js';
import en from '../locale/en.json';
import ko from '../locale/ko.json';
import zh from '../locale/zh.json';
import ja from '../locale/ja.json';

const id = 'dsh-uxml-preview';
const ns = 'uxmlPreview';
const kind = 'uxml-preview';
const MAX_FILE_BYTES = 512 * 1024;
// readBytes refuses a window over the Host's `maxBytes` (2 MiB by default), and readCapped asks for one byte more.
const MAX_IMAGE_BYTES = 2 * 1024 * 1024 - 1;
const mark = (name) => performance.mark(`uxml-preview:${name}`);

const readFailure = (message, extra) => Object.assign(new Error(message), { sourceRead: true }, extra);
const slash = (path) => path.replace(/\\/g, '/');

/** Reads go through the Session's own Host read authority, like DSH's HTML preview. */
function sessionIo(ctx, sessionId) {
  const remote = ctx.remote.workspaceFiles;
  async function readCapped(io, path, baseFile, signal, confine, max) {
    // Ask for one byte past the cap so an oversized file is refused without transferring it.
    const range = { length: max + 1 };
    const result = await remote.readBytes(sessionId, path, baseFile ? { baseFile, range } : { range }, signal);
    if (!result.ok) {
      const missingPath = result.error.details?.path;
      throw readFailure(result.error.message, { missingPath: typeof missingPath === 'string' ? slash(missingPath) : undefined });
    }
    const { data, absolutePath, version, eof } = result.value;
    // readBytes follows the Session's read authority, outside the workspace too; an automatic sheet or image must not.
    // shortcut: checked after the read, not bound to it; the bytes stay in this tab. Bind it when DSH offers a confined read.
    if (confine && !await io.inWorkspace(absolutePath, signal)) throw readFailure(`${basename(absolutePath)} is outside the workspace`, { refused: true });
    if (data.byteLength > max || !eof) throw readFailure(`${basename(absolutePath)} is larger than ${max / 1024} KiB`);
    return { data, path: slash(absolutePath), version };
  }
  return {
    /** An image for the preview: always confined to the workspace. */
    bytes(path, baseFile, signal) {
      return readCapped(this, path, baseFile, signal, true, MAX_IMAGE_BYTES);
    },
    async read(path, baseFile, signal, confine) {
      const { data, path: absolutePath, version } = await readCapped(this, path, baseFile, signal, confine, MAX_FILE_BYTES);
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { throw readFailure(`${basename(absolutePath)} is not UTF-8 text`); }
      return { text, path: absolutePath, version };
    },
    /** Workspace-relative .uxml paths, shallow first; `more` when the Host cut the search short. */
    async listUxml(signal) {
      const result = await remote.search(sessionId, { query: '.uxml', excludedPaths: ['node_modules', 'Library', 'Temp', 'Logs', 'obj'], includeHidden: false, respectGitignore: true }, signal);
      if (!result.ok) throw readFailure(result.error.message);
      // shortcut: the query also matches Unity's X.uxml.meta files, which use up the Host result cap before the filter; narrow it if a large project shows "first matches only" too early.
      const { matches, truncated, incomplete } = result.value;
      return { paths: matches.filter(m => m.type === 'file' && isUxml(m.path)).map(m => m.path), more: truncated || incomplete };
    },
    async absolute(path, signal) {
      const result = await remote.stat(sessionId, path, signal);
      if (!result.ok) throw readFailure(result.error.message);
      return result.value.absolutePath.replace(/\\/g, '/');
    },
    async exists(path, signal) {
      return (await remote.stat(sessionId, path, signal)).ok;
    },
    /** The Host's `list` resolves links and refuses a directory outside the workspace; fail closed on any error. */
    async inWorkspace(path, signal) {
      const dir = slash(path).replace(/\/[^/]*$/, '') || '/';
      return (await remote.list(sessionId, /^[a-z]:$/i.test(dir) ? `${dir}/` : dir, signal).catch(() => ({ ok: false }))).ok;
    },
    /**
     * Call `notify` when the file moves away from `version`. Without a version the last read
     * failed, so a failed frame is the baseline and the first live frame notifies once; the
     * roster keeps this subscription across reloads, so a file that stays unreadable cannot loop.
     * Subscribing holds the Host change feed open (dsh-client-resources resources.ts).
     */
    watch(path, version, signal, notify) {
      const source = ctx.resources.source(fileAddress(sessionId, path));
      let last = version === undefined ? 'failed' : `live:${version}`;
      const observe = () => {
        const next = source.getSnapshot();
        if (next.status !== 'live' && next.status !== 'failed') return;
        const key = next.status === 'live' ? `live:${next.value?.version}` : 'failed';
        if (key !== last) { last = key; notify(); }
      };
      const unsubscribe = source.subscribe(observe);
      signal.addEventListener('abort', unsubscribe, { once: true });
      observe();
    },
  };
}

function GuideIcon({ size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 36 36"><path fill="#537aaa" fillRule="evenodd" d="M8 7h20v22H8zm2 2v18h16V9z"/><path fill="#5a9d8a" d="M12 12h12v3H12zm0 6h5v6h-5zm7 0h5v6h-5z"/></svg>;
}

mark('factory');
export const inject = ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight', 'contextMenus', 'remote', 'remote.workspaceFiles', 'resources'];
export function apply(ctx) {
  mark('client-apply');
  ctx.effect(() => ctx.locale.register(ns, { en: en.ui, zh: zh.ui, ja: ja.ui, ko: ko.ui }));
  const t = ctx.locale.bind(ns);
  const ios = new Map();
  const files = { io: (sessionId) => ios.get(sessionId) ?? ios.set(sessionId, sessionIo(ctx, sessionId)).get(sessionId) };
  const Body = (props) => {
    const tab = props.useTabInfo().tab;
    const [sample, setSample] = React.useState(false);
    const file = React.useMemo(() => parseFileAddress(tab.contentId), [tab.contentId]);
    const actions = tab.actions;
    const bindRefresh = React.useCallback((refresh) => actions.bindCommands({ refresh }), [actions]);
    const appendDraft = (text) => {
      const span = props.inputActions?.captureInsertion();
      return !!span && props.inputActions.insertText(text, { ...span, start: span.end }) === true;
    };
    if (sample || file) return <MountedPreview file={file} io={file ? files.io(file.sessionId) : null}
      signal={tab.signal} visible={tab.visible} bindRefresh={bindRefresh} appendDraft={appendDraft} t={props.t} />;
    return <FilePicker t={props.t} io={files.io(props.sessionId)} onSample={() => setSample(true)}
      onOpen={(path) => {
        // The root open acts on the mounted session; skip it if the user switched sessions or closed the tab during the stat.
        if (tab.signal.aborted || ctx.sidebarRight.mounted.getSnapshot() !== props.sessionId) return;
        ctx.sidebarRight.openResource(fileAddress(props.sessionId, path), { kind, replaceTab: tab.id });
      }} />;
  };
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id, kind,
    // No `patterns`: a normal click keeps opening the text editor; this tab opens only by kind.
    canOpen: (address) => { const file = parseFileAddress(address); return !file || isUxml(file.path); },
    title: (address) => { const file = parseFileAddress(address); return file ? basename(file.path) : t('preview.title'); },
    guide: [{ id: 'sample', order: 90, title: () => t('preview.title'), description: () => t('preview.guide'), icon: GuideIcon }],
  }));
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: id, locale: ns }, Body)));
  // A normal click opens the file in DSH's document tab; offer the preview from its toolbar.
  const open = (sessionId, path) => ctx.sidebarRight.openResource(fileAddress(sessionId, path), { kind, destination: 'sidebar' });
  // shortcut: rc.5 passes these slots only `absolutePath`, so a file from another session shown in this
  // sidebar opens against the sidebar's session. Use the tab's contentId when DSH passes it to these slots.
  const OpenButton =({ absolutePath, sessionId }) => isUxml(absolutePath)
    ? <button type="button" title={t('menu.open')} onClick={() => open(sessionId, absolutePath.replace(/\\/g, '/'))}
        style={{ font: 'inherit', fontSize: 12, color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: 4, padding: '1px 8px', opacity: 0.85, cursor: 'pointer', whiteSpace: 'nowrap' }}>{t('menu.short')}</button>
    : null;
  for (const name of ['sidebar.right.tab.document.actions', 'sidebar.right.tab.document.unpreviewable']) {
    ctx.effect(() => ctx.slots.inject(name, () => ctx.slots.register({ name, id: `${id}/open`, order: 10, label: () => t('menu.open') }, OpenButton)));
  }
  // Better Sidebar (optional) takes the file click with its own editor; offer the preview there too.
  ctx.plugin({
    name: `${id}/better-sidebar`,
    inject: ['betterSidebar'],
    apply(sub) {
      const bs = sub.betterSidebar;
      const action = { id: `${id}:open`, label: () => t('menu.short'), title: () => t('menu.open'), run: (c) => open(c.sessionId, c.path.replace(/\\/g, '/')) };
      if (bs.features?.includes('tabActions')) sub.effect(() => bs.registerTabAction({ ...action, when: (c) => !c.isDir && isUxml(c.path) }));
      if (bs.features?.includes('fileActions')) sub.effect(() => bs.registerFileAction({ ...action, label: () => t('menu.open'), when: (r) => !r.isDir && !!r.sessionId && isUxml(r.path) }));
    },
  });
  ctx.effect(() => ctx.contextMenus.register({
    id: `${id}/open`,
    target: 'file',
    order: 50,
    resolve: (target) => isUxml(target.path) ? [{
      id: 'open',
      label: t('menu.open'),
      failureLabel: t('menu.openFailed'),
      // async: a throw from openResource becomes the menu's visible failure toast
      run: async () => { open(target.sessionId, target.path); },
    }] : [],
  }));
}
