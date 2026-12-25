import React from 'react';
import { readyEngine, renderSource, hit, svgAsset } from './engine.js';
import { PreviewPane } from './pane.js';
import { loadSources, loadAssets } from './sources.js';
import { basename } from './address.js';
import { createWatchRoster } from './watch-roster.js';
import uxml from './sample.uxml';
import uss from './sample.uss';

const { useCallback, useEffect, useRef, useState } = React;
const sizes = [[1920, 1080], [1280, 720], [1080, 1920]];
const presets = sizes.map(([width, height], id) => ({ id: String(id), label: `${width}×${height}` }));
const MIN_ZOOM = .05, MAX_ZOOM = 2;
const mark = (name) => performance.mark(`uxml-preview:${name}`);
// Agent-facing text stays English in every UI language, like the draft labels and diagnostics.
const SAMPLE_REQUEST = 'Read-only UXML preview sample. Review this element; do not edit packaged files.';

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

let fontCount = 0;

/**
 * Image or font bytes → what the engine's resolveAsset / resolveFont accepts, or null.
 * Anything that must be released (object URLs, registered fonts) adds a function to `disposers`.
 */
async function toAsset(file, disposers) {
  const ext = file.path.slice(file.path.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'ttf' || ext === 'otf') {
    const face = new FontFace(`uxml-preview-font-${++fontCount}`, file.data);
    try { await face.load(); } catch { return null; } // not a font the browser can read
    document.fonts.add(face); // document fonts reach the preview's shadow root
    disposers.push(() => document.fonts.delete(face));
    return face.family;
  }
  if (ext === 'svg') {
    try { return svgAsset(new TextDecoder('utf-8', { fatal: true }).decode(file.data)); } catch { return null; }
  }
  const blob = new Blob([file.data], { type: IMAGE_TYPES[ext] });
  let bitmap;
  try { bitmap = await createImageBitmap(blob); } catch { return null; } // not a decodable image: keep the placeholder
  const url = URL.createObjectURL(blob);
  disposers.push(() => URL.revokeObjectURL(url));
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return { url, ...size };
}

function shadowOf(root) {
  if (root.shadowRoot) return root.shadowRoot;
  const shadow = root.attachShadow({ mode: 'open' });
  const sheet = document.createElement('style');
  sheet.textContent = `:host{display:block;position:relative;direction:ltr;font-family:sans-serif;line-height:normal;color:#202020} .stage{position:absolute;inset:0;visibility:hidden;pointer-events:none;overflow:hidden} .stage.live{visibility:visible;pointer-events:auto} .stage.runtime{background-color:#fff;background-image:conic-gradient(#e9ecef 25%,#fff 0 50%,#e9ecef 0 75%,#fff 0);background-size:40px 40px} .stage.editor{background:#303134} .painting{width:100%;height:100%;position:relative} .outline{position:absolute;box-sizing:border-box;pointer-events:none;outline:none;border:2px solid #3778ff;z-index:10} .outline.selected{border-color:#177a64;z-index:11} .label{position:absolute;top:0;left:0;pointer-events:none;transform-origin:top left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:600 11px/18px sans-serif;padding:0 5px;box-sizing:border-box;background:#235ccc;color:#fff;border-radius:3px;z-index:12} [hidden]{display:none !important}`;
  shadow.append(sheet);
  return shadow;
}

export function MountedPreview({ file, io, signal: closeSignal, visible, bindRefresh, appendDraft, t }) {
  const surface = useRef(null), viewport = useRef(null), active = useRef(null);
  const [preset, setPreset] = useState('0'), [theme, setTheme] = useState('runtime');
  const [scale, setScale] = useState(null), [room, setRoom] = useState({ width:0,height:0 });
  const [revision, bump] = useState(0);
  const settledReload = useRef(0);
  const [drawnSize, setDrawnSize] = useState(null);
  const [status, setStatus] = useState('loading'), [stale, setStale] = useState(false);
  const [nodes, setNodes] = useState([]), [warnings, setWarnings] = useState([]);
  const [hover, setHover] = useState(null), [selected, setSelected] = useState(null);
  const [change, setChange] = useState('');
  const [feedback, setFeedback] = useState(null), [copy, setCopy] = useState(null);
  const loaded = useRef(null), watching = useRef(null);
  const latestCopy = useRef(null); // each failed insertion gets a new object, so identity tells requests apart
  const replaceCopy = (next) => { latestCopy.current = next; setCopy(next); }; // sync, so a pending clipboard write sees it at once
  const [width,height] = sizes[Number(preset)];
  const visibleWidth = drawnSize?.width ?? width, visibleHeight = drawnSize?.height ?? height;
  const fit = Math.max(0.01, Math.min(1, (room.width || 280) / visibleWidth, (room.height || 300) / visibleHeight));
  const actual = scale ?? fit;
  const reload = useCallback(() => bump(x => x + 1), []);
  useEffect(() => bindRefresh(reload), [bindRefresh, reload]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setRoom(old => old.width === element.clientWidth && old.height === element.clientHeight ? old : {width:element.clientWidth,height:element.clientHeight});
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    measure();
    return () => watcher.disconnect();
  }, []);
  useEffect(() => () => {
    active.current?.release();
    active.current = null;
  }, []);
  const chosen = useRef(null); // the last target the user picked; its draft text survives refreshes
  const choose = useCallback((node) => {
    setSelected(node);
    const key = node && `${node.target}\n${node.line}`;
    if (key === chosen.current) return;
    chosen.current = key;
    setChange('');
    replaceCopy(null);
    setFeedback(null);
  }, []);
  useEffect(() => {
    if (!file) return;
    let versions = new Map(), timer;
    // One save often touches several files; coalesce their notices into one reload.
    const later = () => { clearTimeout(timer); timer = setTimeout(reload, 150); };
    const roster = createWatchRoster((path, signal, notify) => io.watch(path, versions.get(path), signal, notify), later);
    // Missing paths stay watched without a version, so a file that appears later refreshes the preview.
    // Images are known only after the first paint; until then keep the last run's, so their watches are not
    // dropped and re-added (a re-added watch notifies at once, which would reload forever).
    let imageWatch = { images: [], missing: [] };
    watching.current = ({ entry, sheets = [], missing = [] }, assets = imageWatch) => {
      imageWatch = assets;
      versions = new Map([[entry.path, entry.version], ...[...sheets, ...assets.images].map(file => [file.path, file.version]), ...[...missing, ...assets.missing].map(path => [path, undefined])]);
      try { roster.replace(versions.keys()); } catch (error) { console.error('[dsh-uxml-preview] Watch failed', error); }
    };
    return () => { clearTimeout(timer); watching.current = null; roster.dispose(); };
  }, [file, io, reload]);
  useEffect(() => {
    let cancelled = false;
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, closeSignal]);
    if (active.current) active.current.stage.inert = true;
    setStale(Boolean(active.current));
    setStatus('loading'); // `stale` blocks a request against the old selection until the new paint confirms it
    setHover(null);
    void (async () => {
      const host = surface.current;
      if (!host) throw new Error('Preview surface is not available');
      const shadow = shadowOf(host);
      mark('yoga-start');
      await readyEngine();
      mark('yoga-ready');
      if (cancelled || closeSignal.aborted) return;
      const src = file
        ? await loadSources(file.path, io, signal).catch((error) => {
          if (!signal.aborted && !active.current) watching.current?.({ entry:{ path:file.path } }); // retry when the file appears
          throw error;
        })
        : { entry:{ text:uxml, path:'sample.uxml' }, resolve:(url, from) => url === 'sample.uss' && from === null ? uss : null, sheets:[] };
      if (cancelled || closeSignal.aborted) return;
      if (file) watching.current?.(src); // before the paint, so a save can recover a failed first paint
      const stage = document.createElement('div');
      stage.className = `stage ${theme}`;
      stage.style.width = `${width}px`;
      stage.style.height = `${height}px`;
      stage.inert = true;
      const paint = document.createElement('div');
      paint.className = 'painting';
      stage.append(paint);
      shadow.append(stage);
      let view;
      let committed = false;
      const assets = new Map(), disposers = [];
      const revoke = () => disposers.forEach(dispose => dispose());
      try {
        // Images map to an asset object and fonts to a family name; one key space, since a path has one extension.
        const lookup = (path, form) => assets.get(`${form}\0${path}`) ?? null;
        const draw = () => renderSource({ source:src.entry.text, entryFile:basename(src.entry.path), resolveImport:src.resolve,
          resolveAsset:lookup, resolveFont:lookup, theme, size:{width,height} }, paint);
        view = draw();
        // Images are read only after a render names them; the second render draws what was found.
        if (file) {
          const found = view.assets.length ? await loadAssets(view.assets, src, io, signal) : { files:new Map(), missing:[] };
          if (cancelled || closeSignal.aborted) return;
          for (const [key, image] of found.files) {
            signal.throwIfAborted();
            const asset = await toAsset(image, disposers);
            if (asset) assets.set(key, asset);
          }
          if (cancelled || closeSignal.aborted) return;
          watching.current?.(src, { images:[...found.files.values()], missing:found.missing });
          if (assets.size) {
            const old = view;
            view = undefined;
            old.dispose();
            view = draw();
          }
        }
        const mapping = view.nodes;
        if (!file && ![...mapping.values()].some(node => node.target === 'Button#save-button')) throw new Error('Sample button did not render');
        const move = (event) => {
          const next = hit(event, paint, mapping); // composedPath() is only valid during dispatch
          setHover(previous => previous?.id === next?.id ? previous : next);
        };
        const leave = () => setHover(null);
        const click = (event) => {
          const next = hit(event, paint, mapping);
          if (next) { event.preventDefault(); choose(next); }
        };
        stage.addEventListener('pointermove', move);
        stage.addEventListener('pointerleave', leave);
        stage.addEventListener('click', click);
        const overlays = ['outline','outline selected','label'].map((name) => {
          const el = document.createElement('div'); el.className = name; el.hidden = true; el.setAttribute('aria-hidden','true'); stage.append(el); return el;
        });
        const prev = active.current;
        stage.classList.add('live');
        stage.inert = false;
        const rendered = view;
        active.current = { stage, view, mapping, overlays, release() { try { rendered.dispose(); } finally { stage.remove(); revoke(); } } };
        committed = true;
        loaded.current = src;
        // Keep the selection only when the new paint has the same element; otherwise the user picks again.
        setSelected(old => old && [...mapping.values()].find(node => node.target === old.target && node.line === old.line) || null);
        try { prev?.release(); } catch (error) { console.error('[dsh-uxml-preview] Dispose failed', error); }
        setDrawnSize({width,height});
        setNodes([...mapping.values()]);
        setWarnings(view.warnings);
        setStale(false);
        setStatus('ready');
        mark('rendered');
        if (revision > settledReload.current) {
          settledReload.current = revision;
          setFeedback({ kind:'success', text:t('preview.refreshed') });
        }
      } finally {
        if (!committed) { try { view?.dispose(); } finally { stage.remove(); revoke(); } }
      }
    })().catch(error => {
      if (cancelled || closeSignal.aborted) return;
      mark('failed');
      console.error('[dsh-uxml-preview] Render failed', error);
      setStatus('error');
      setStale(Boolean(active.current));
      setFeedback({kind:'error', text:error?.engineInit ? t('preview.wasmError') : error?.sourceRead ? `${t('preview.readError')} ${error.message}` : t('preview.renderError')});
    });
    return () => { cancelled = true; abort.abort(); };
    // A new file, theme, preset, refresh, or watched save changes this render's inputs.
  }, [file,io,width,height,theme,revision,closeSignal]);
  useEffect(() => {
    const current = active.current;
    const element = viewport.current;
    if (!current || !element || !drawnSize) return;
    const overlays = current.overlays;
    const draw = () => {
      const base = current.stage.getBoundingClientRect();
      const view = element.getBoundingClientRect();
      const local = (rect) => ({ x:(rect.left-base.left)/actual, y:(rect.top-base.top)/actual, w:rect.width/actual, h:rect.height/actual });
      const target = (node) => node && current.view.elementOf(node.id)?.getBoundingClientRect();
      const rects = [target(hover),target(selected)];
      rects.forEach((rect,i) => {
        const box = overlays[i]; box.hidden = !rect;
        if (!rect) return;
        const {x,y,w,h} = local(rect);
        box.style.cssText = `left:${Math.max(0,x)}px;top:${Math.max(0,y)}px;width:${Math.max(0,Math.min(w,drawnSize.width-x)-Math.max(0,-x))}px;height:${Math.max(0,Math.min(h,drawnSize.height-y)-Math.max(0,-y))}px;border-width:${2/actual}px;`;
      });
      const label = overlays[2];
      const rect = rects[0] ?? rects[1];
      const xmin = Math.max(base.left,view.left), xmax = Math.min(base.right,view.left + element.clientWidth);
      const ymin = Math.max(base.top,view.top), ymax = Math.min(base.bottom,view.top + element.clientHeight);
      label.hidden = !rect || xmax-xmin < 22 || ymax-ymin < 22 || rect.right < xmin || rect.left > xmax || rect.bottom < ymin || rect.top > ymax;
      if (label.hidden) return;
      label.textContent = (hover ?? selected).label;
      label.style.maxWidth = `${xmax-xmin-4}px`;
      label.style.transform = `scale(${1/actual})`;
      const lw = Math.min(label.offsetWidth,xmax-xmin-4);
      const left = Math.max(xmin+2,Math.min(rect.left,xmax-lw-2));
      const top = Math.max(ymin+2,Math.min(rect.top-20,ymax-20));
      label.style.left = `${(left-base.left)/actual}px`;
      label.style.top = `${(top-base.top)/actual}px`;
    };
    draw();
    element.addEventListener('scroll',draw,{passive:true});
    return () => element.removeEventListener('scroll',draw);
  }, [hover,selected,status,actual,room,drawnSize]);
  useEffect(() => {
    if (!feedback || feedback.kind === 'error') return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
  const zoom = (action) => {
    if (action === 'fit') setScale(null);
    else if (action === 'actual') setScale(1);
    // Never let "zoom out" jump up when the current scale is already below MIN_ZOOM.
    else setScale(Math.max(Math.min(MIN_ZOOM, actual), Math.min(MAX_ZOOM, actual * (action === 'in' ? 1.25 : .8))));
  };
  const addRequest = () => {
    if (!selected || status !== 'ready' || stale || !visible) return;
    const intent = change.trim();
    const src = loaded.current;
    // Host-reported absolute paths: unambiguous for the agent even with several Unity projects open.
    const linked = file ? src.sheets.map(sheet => sheet.path).join(', ') || '—' : 'sample.uss';
    const request = `\n${file ? '' : `${SAMPLE_REQUEST}\n`}Target: ${selected.target} · ${src.entry.path}:${selected.line}\nUSS classes: ${selected.classes.map(name => `.${name}`).join(', ') || '—'}\nLinked USS: ${linked}\nPreview: ${width} × ${height}, ${theme}\n${intent ? `Change: ${intent}\n` : ''}`;
    let accepted = false;
    try {
      accepted = appendDraft(request) === true;
    } catch { /* Preserve the request below. */ }
    if (accepted) setChange('');
    replaceCopy(accepted ? null : { text:request.trim() }); // the leading newline is only for appending to a draft
    setFeedback({kind:accepted ? 'success' : 'error', text:t(accepted ? 'preview.inserted' : 'preview.insertFailed')});
  };
  const copyRequest = async () => {
    const pending = copy;
    if (!pending) return;
    let ok = true;
    try { await navigator.clipboard.writeText(pending.text); } catch { ok = false; }
    if (latestCopy.current !== pending) return; // a late completion must not touch a newer request
    if (ok) replaceCopy(null);
    setFeedback({kind:ok ? 'success' : 'error', text:t(ok ? 'preview.copied' : 'preview.copyFailed')});
  };
  const selectFromList = (id) => {
    const current = active.current;
    if (!current || status !== 'ready' || stale) return;
    choose(current.mapping.get(String(id)) ?? null);
    const v = viewport.current;
    const box = current.view.elementOf(id)?.getBoundingClientRect();
    if (!v || !box) return;
    const view = v.getBoundingClientRect();
    const reveal = (start,end,min,size) => start < min || end - start > size ? start-min : Math.max(0,end-min-size);
    v.scrollBy({ left:reveal(box.left,box.right,view.left,v.clientWidth), top:reveal(box.top,box.bottom,view.top,v.clientHeight) });
  };
  return <PreviewPane {...{t,surfaceRef:surface,viewportRef:viewport,width:visibleWidth,height:visibleHeight,scale:actual,fitted:scale === null,preset,presets,theme,setPreset,setTheme,zoom,status,stale,reload,hover,selected,change,setChange,nodes,warnings,select:selectFromList,feedback,addRequest,copyRequest,canCopy:!!copy,copyText:copy?.text ?? ''}} />;
}
