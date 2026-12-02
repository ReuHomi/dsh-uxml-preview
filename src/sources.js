// Load one UXML revision and the USS files it references, through an injected
// reader so this file stays free of DSH and testable in Node.
import { pendingImports } from './engine.js';

export const MAX_SHEETS = 8; // USS reads per load, failed ones included

/**
 * Where a `<Style src>` / `@import` reference points, or null when the preview must not read it.
 * Path resolution itself belongs to the DSH Host (`readBytes` with `baseFile`), as in DSH's own
 * HTML preview; this only refuses shapes that are not a relative or Unity project path to a .uss file.
 */
export function resolveStyle(url, fromPath, unityRoot) {
  // UI Builder writes project://database/Assets/x.uss?fileID=…&guid=…&type=3#x
  let path = url.replace(/^project:\/\/database\//i, '/').split(/[?#]/)[0];
  try { path = decodeURIComponent(path); } catch { return null; }
  if (!path || path.includes('\0') || path.includes('\\') || !/\.uss$/i.test(path)) return null;
  if (path.startsWith('/Assets/')) return unityRoot == null ? null : { path: unityRoot + path.slice(1) };
  if (/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(path)) return null; // other schemes, drives, absolute paths
  return { path, baseFile: fromPath };
}

/** Where the Host will look for `target`, so a missing file can be watched until it appears. */
export function expectedPath(target) {
  if (!target.baseFile) return target.path;
  const out = [];
  for (const part of `${target.baseFile.slice(0, target.baseFile.lastIndexOf('/') + 1)}${target.path}`.split('/')) {
    if (part === '..') { if (out.length > 1) out.pop(); } else if (part !== '.') out.push(part);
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
 * @param io `{ read(path, baseFile, signal) -> { text, path, version }, exists(path, signal) -> boolean }`
 * @returns `{ entry, resolve(url, from), sheets: [{ url, path, version }], missing: [path], unityRoot }`
 */
export async function loadSources(entryPath, io, signal) {
  const entry = await io.read(entryPath, undefined, signal);
  let unityRoot = null;
  for (const root of unityRootCandidates(entry.path)) {
    if (await io.exists(`${root}ProjectSettings/ProjectVersion.txt`, signal)) { unityRoot = root; break; }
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
      const target = reads < MAX_SHEETS ? resolveStyle(url, paths.get(from), unityRoot) : null;
      if (target) reads++;
      let file = null;
      if (target) {
        try {
          file = await io.read(target.path, target.baseFile, signal);
        } catch (error) {
          if (signal?.aborted) throw error;
          missing.push(expectedPath(target));
        }
      }
      results.set(key(url, from), file);
      if (file) { paths.set(url, file.path); sheets.push({ url, path: file.path, version: file.version }); }
    }
  }
  return { entry, resolve, sheets, missing, unityRoot };
}
