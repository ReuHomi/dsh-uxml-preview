// The only module that touches the uxml-preview API. An engine upgrade should
// change this file and test/engine.test.mjs, not the React pane.
import { loadLayoutEngine, parse, render, NODE_ATTRIBUTE, PART_OWNER_ATTRIBUTE } from 'uxml-preview';
import { prepareSvg } from 'uxml-preview/svg';

/** SVG text → the engine's checked image (scripts and external references are refused upstream). */
// shortcut: uxml-preview 0.9.0 refuses the rendering hints design tools export (`shape-rendering` and kin);
// they change no geometry, so drop them first. Remove once prepareSvg ignores them upstream.
export const svgAsset = (text) => prepareSvg(text.replace(/\s(?:shape|text|image|color)-rendering\s*=\s*("[^"]*"|'[^']*')/g, ''));

let ready;
export function readyEngine(load = loadLayoutEngine) {
  ready ??= load().catch((error) => {
    ready = undefined; // let Reload retry; a CSP block fails again with the same error
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { engineInit: true });
  });
  return ready;
}

export function lineStarts(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
}

/** 1-based line of `offset`. */
export function lineAt(starts, offset) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

/** Rendered source elements in document order, keyed by the DOM marker value. */
export function indexNodes(doc, rendered) {
  const starts = lineStarts(doc.source);
  const index = new Map();
  const visit = (node, depth) => {
    const shown = rendered.has(node.id) && node !== doc.root && node.name.local !== 'UXML';
    if (shown) {
      const attr = (key) => node.attributes.find((a) => a.name === key)?.value;
      const name = attr('name');
      const classes = attr('class')?.trim().split(/\s+/).filter(Boolean) ?? [];
      const line = lineAt(starts, node.spans.openTag.start);
      const target = node.name.local + (name ? `#${name}` : '');
      index.set(String(node.id), { id: String(node.id), label: `${target} · L${line}`, target, classes, line, depth });
    }
    for (const child of node.children) visit(child, shown ? depth + 1 : depth);
  };
  visit(doc.root, 0);
  return index;
}

/**
 * Keep the engine's structured data; `message` is display text only and may be reworded upstream.
 * `groups` pairs each warning list with the document its spans index: parser warnings with the
 * source document, render warnings with the expanded `result.document`.
 */
export function normalizeWarnings(groups, entryFile) {
  const seen = new Set(), out = [];
  const starts = new Map();
  const linesOf = (text) => { if (!starts.has(text)) starts.set(text, lineStarts(text)); return starts.get(text); };
  for (const [doc, warnings] of groups) {
    for (const w of warnings) {
      let file = w.sourceDocument ?? null, line = null;
      if (w.at?.in === 'uxml') {
        // Another UXML's text is not available here; show its name rather than a wrong line.
        if (file == null) { file = entryFile; line = lineAt(linesOf(doc.source), w.at.span.start); }
      } else if (w.at?.in === 'uss') {
        const sheet = doc.sheets[w.at.sheet];
        file = w.at.url ?? sheet?.origin ?? file;
        if (sheet) line = lineAt(linesOf(sheet.source), w.at.span.start);
      }
      const at = w.at ? [w.at.in, w.at.sheet, w.at.span.start, w.at.span.end] : [];
      const key = [w.kind, w.message, file, ...at, w.node].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, kind: w.kind, message: w.message, file, line, node: w.node == null ? null : String(w.node) });
    }
  }
  return out;
}

/** `[url, from]` pairs the parser asked for that `known(url, from)` could not supply. */
export function pendingImports(source, known) {
  const missing = [];
  parse(source, undefined, { resolveImport(url, from) {
    const text = known(url, from);
    if (text == null) missing.push([url, from]);
    return text ?? null;
  } });
  return missing;
}

/** `{ path, form, role }` image and font references the render could not resolve, once each, as written. */
export function unresolvedAssets(warnings) {
  const seen = new Map();
  for (const w of warnings) {
    const s = w.kind === 'asset-unresolved' ? w.subject : null;
    if (s?.kind === 'asset' && typeof s.path === 'string') seen.set(`${s.form}\0${s.path}`, { path: s.path, form: s.form, role: s.role === 'font' ? 'font' : 'image' });
  }
  return [...seen.values()];
}

/** Parse and paint one source revision into `paint`. Caller owns `dispose()`. */
export function renderSource({ source, entryFile, resolveImport, resolveAsset, resolveFont, theme, size }, paint) {
  const doc = parse(source, undefined, { resolveImport });
  const result = render(doc, paint, { theme, size, resolveAsset, resolveFont });
  try {
    return {
      nodes: indexNodes(doc, result.elements),
      warnings: normalizeWarnings([[doc, doc.warnings], [result.document ?? doc, result.warnings]], entryFile),
      assets: unresolvedAssets(result.warnings),
      elementOf: (id) => result.elements.get(Number(id)),
      dispose: () => result.dispose(),
    };
  } catch (error) {
    result.dispose();
    throw error;
  }
}

/** The nearest indexed source node under a pointer event, or null. Stops at `paint`. */
export function hit(event, paint, nodes) {
  for (const el of event.composedPath()) {
    if (el === paint) break;
    const key = el?.getAttribute?.(NODE_ATTRIBUTE) ?? el?.getAttribute?.(PART_OWNER_ATTRIBUTE);
    if (nodes.has(key)) return nodes.get(key);
  }
  return null;
}
