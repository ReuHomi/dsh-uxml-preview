// Load one UXML revision and the USS files it references, through an injected
// reader so this file stays free of DSH and testable in Node.
import { pendingImports } from './engine.js';

export const MAX_SHEETS = 8; // USS reads per load, failed ones included
const unityRoots = new WeakMap(); // io -> resolved entry path -> verified root

/**
 * Where a `<Style src>` / `@import` reference points, or null when the preview must not read it.
 * Path resolution itself belongs to the DSH Host (`readBytes` with `baseFile`), as in DSH's own
 * HTML preview; this only refuses shapes that are not a relative or Unity project path to a .uss file.
 */
export function resolveStyle(url, fromPath, unityRoot) {
  return resolveProjectFile(url, fromPath, unityRoot, /\.uss$/i);
}

export const IMAGE_FILE = /\.(?:png|jpe?g|webp|gif|svg)$/i;
export const FONT_FILE = /\.(?:ttf|otf)$/i;

function resolveProjectFile(url, fromPath, unityRoot, extension) {
  // UI Builder writes project://database/Assets/x.uss?fileID=…&guid=…&type=3#x
  let path = url.replace(/^project:\/\/database\//i, '/').split(/[?#]/)[0];
  try { path = decodeURIComponent(path); } catch { return null; }
  if (!path || path.includes('\0') || path.includes('\\') || !extension.test(path)) return null;
  if (path.startsWith('/Assets/')) return unityRoot == null ? null : { path: unityRoot + path.slice(1) };
  if (/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(path)) return null; // other schemes, drives, absolute paths
  return { path, baseFile: fromPath };
}

/** Where the Host will look for `target`, so a missing file can be watched until it appears. */
export function expectedPath(target) {
  if (!target.baseFile) return target.path;
  const out = [];
  for (const part of `${target.baseFile.slice(0, target.baseFile.lastIndexOf('/') + 1)}${target.path}`.split('/')) {
    if (part === '..') { if (out.length > 1) out.pop(); } else if (part !== '.' && (part !== '' || out.length === 0)) out.push(part);
  }
  return out.join('/');
}

/** Unity project roots that could hold `path`, nearest first: each prefix that ends before an `Assets/` segment. */
export function unityRootCandidates(path) {
  const parts = path.replace(/\\/g, '/').split('/');
  const roots = [];
  for (let i = parts.length - 2; i >= 0; i--) if (parts[i] === 'Assets') roots.push(parts.slice(0, i).join('/') + (i ? '/' : ''));
  return roots;
}

/**
 * @param io `{ read(path, baseFile, signal, confine) -> { text, path, version }, exists(path, signal) -> boolean,
 *   inWorkspace?(path, signal) -> boolean }`. With `confine`, `read` refuses a file outside the workspace
 *   with an error carrying `refused: true`; such a sheet is neither applied nor watched.
 *   Read errors may carry a forward-slashed `missingPath` for watching.
 * @returns `{ entry, resolve(url, from), sheets: [{ url, path, version }], missing: [path], unityRoot }`
 */
export async function loadSources(entryPath, io, signal) {
  const entry = await io.read(entryPath, undefined, signal);
  let roots = unityRoots.get(io);
  if (!roots) unityRoots.set(io, roots = new Map());
  let unityRoot = roots.get(entry.path) ?? null;
  if (unityRoot === null) {
    for (const root of unityRootCandidates(entry.path)) {
      if (!await io.exists(`${root}ProjectSettings/ProjectVersion.txt`, signal)) continue;
      roots.set(entry.path, unityRoot = root);
      break;
    }
  }
  const key = (url, from) => `${from ?? ''}\0${url}`;
  const results = new Map(); // key -> file | null (refused or unreadable; the engine reports it unresolved)
  // shortcut: uxml-preview 0.8.0 passes a nested import's `from` as the parent's raw URL, so two
  // sheets with the same reference text in different folders share one entry here and in the parser.
  // Upgrade when the engine passes a resolved origin (upstream uxml-preview change).
  const paths = new Map([[null, entry.path]]); // the engine's `from` (a reference as written) -> real path
  const sheets = [], missing = [];
  let reads = 0; // the budget counts attempts, so missing references cannot cause unbounded Host calls
  const resolve = (url, from) => results.get(key(url, from))?.text ?? null;
  for (;;) {
    signal?.throwIfAborted();
    const fresh = pendingImports(entry.text, resolve).filter(([url, from]) => !results.has(key(url, from)));
    if (fresh.length === 0) break;
    for (const [url, from] of fresh) {
      if (results.has(key(url, from))) continue; // a repeated link: one read, and its result stays
      const target = reads < MAX_SHEETS ? resolveStyle(url, paths.get(from), unityRoot) : null;
      if (target) reads++;
      let file = null;
      if (target) {
        try {
          file = await io.read(target.path, target.baseFile, signal, true);
        } catch (error) {
          if (signal?.aborted) throw error;
          // Watch where the Host looked, so a file that appears there refreshes the preview.
          const path = error?.refused ? null : error?.missingPath ?? expectedPath(target);
          if (path && (!io.inWorkspace || await io.inWorkspace(path, signal))) missing.push(path);
        }
      }
      results.set(key(url, from), file);
      if (file) { paths.set(url, file.path); sheets.push({ url, path: file.path, version: file.version }); }
    }
  }
  return { entry, resolve, sheets, missing, unityRoot };
}

export const MAX_ASSETS = 64; // image and font reads per render, failed ones included; icon-heavy screens need dozens

/**
 * Read the images and fonts (.ttf/.otf) a render could not resolve. `refs` are the engine's `{ path, form }` as written;
 * `io.bytes(path, baseFile, signal)` reads inside the workspace only and returns `{ data, path, version }`.
 * @returns `{ files: Map<"form\0path", file>, missing: [path] }`
 */
export async function loadAssets(refs, src, io, signal) {
  const files = new Map(), missing = [];
  // shortcut: the engine does not say which file a relative url() came from, so try the UXML's folder,
  // then each linked sheet's; upgrade when uxml-preview passes the origin to resolveAsset.
  const bases = [...new Set([src.entry.path, ...src.sheets.map(sheet => sheet.path)])];
  let reads = 0;
  for (const { path: url, form, role } of refs) {
    // shortcut: resource("name") needs Unity's Resources lookup; it stays a placeholder.
    if (form !== 'url') continue;
    let first = null;
    for (const base of bases) {
      const target = reads < MAX_ASSETS ? resolveProjectFile(url, base, src.unityRoot, role === 'font' ? FONT_FILE : IMAGE_FILE) : null;
      if (!target) break;
      reads++;
      first ??= target;
      try {
        files.set(`${form}\0${url}`, await io.bytes(target.path, target.baseFile, signal));
        first = null;
        break;
      } catch (error) {
        if (signal?.aborted) throw error;
        if (error?.refused) { first = null; break; } // outside the workspace: neither shown nor watched
        if (!target.baseFile) break; // a project path has one place to look
      }
    }
    // Watch the first place looked, so an image saved there later refreshes the preview.
    const path = first && expectedPath(first);
    if (path && (!io.inWorkspace || await io.inWorkspace(path, signal))) missing.push(path);
  }
  return { files, missing };
}
