import React from 'react';
import { loadLayoutEngine, parse, render, NODE_ATTRIBUTE, PART_OWNER_ATTRIBUTE } from 'uxml-preview';
import { PreviewPane } from './pane.js';
import uxml from './sample.uxml';
import uss from './sample.uss';
import en from '../locale/en.json';
import ko from '../locale/ko.json';
import zh from '../locale/zh.json';

const { useCallback, useEffect, useRef, useState } = React;
const id = 'dsh-uxml-preview';
const ns = 'uxmlPreviewStep0';
const kind = 'uxml-preview-step0';
const sizes = [[1920, 1080], [1280, 720], [1080, 1920]];
const presets = sizes.map(([width, height], id) => ({ id: String(id), label: `${width}×${height}` }));
let engine;
const mark = (name) => performance.mark(`uxml-preview:${name}`);
function readyEngine() {
  if (engine === undefined) {
    mark('yoga-start');
    engine = loadLayoutEngine().then(() => { mark('yoga-ready'); }, error => {
      engine = undefined;
      throw error;
    });
  }
  return engine;
}

function nodesOf(doc, result) {
  const index = new Map();
  const visit = (node) => {
    if (result.elements.has(node.id) && node !== doc.root && node.name.local !== 'UXML') {
      const name = node.attributes.find(attr => attr.name === 'name')?.value;
      const classes = node.attributes.find(attr => attr.name === 'class')?.value.trim().split(/\s+/).filter(Boolean) ?? [];
      const line = uxml.slice(0, node.spans.openTag.start).split('\n').length;
      const target = node.name.local + (name ? `#${name}` : '');
      index.set(String(node.id), { id: String(node.id), label:`${target} · L${line}`, target, classes, line });
    }
    node.children.forEach(visit);
  };
  visit(doc.root);
  return index;
}

function shadowOf(root) {
  if (root.shadowRoot) return root.shadowRoot;
  const shadow = root.attachShadow({ mode: 'open' });
  const sheet = document.createElement('style');
  sheet.textContent = `:host{display:block;position:relative;direction:ltr;font-family:sans-serif;line-height:normal;color:#202020} .stage{position:absolute;inset:0;visibility:hidden;pointer-events:none;overflow:hidden} .stage.live{visibility:visible;pointer-events:auto} .stage.runtime{background-color:#fff;background-image:conic-gradient(#e9ecef 25%,#fff 0 50%,#e9ecef 0 75%,#fff 0);background-size:40px 40px} .stage.editor{background:#303134} .painting{width:100%;height:100%;position:relative} .outline{position:absolute;box-sizing:border-box;pointer-events:none;outline:none;border:2px solid #3778ff;z-index:10} .outline.selected{border-color:#177a64;z-index:11} .label{position:absolute;top:0;left:0;pointer-events:none;transform-origin:top left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:600 11px/18px sans-serif;padding:0 5px;box-sizing:border-box;background:#235ccc;color:#fff;border-radius:3px;z-index:12} [hidden]{display:none !important}`;
  shadow.append(sheet);
  return shadow;
}

function MountedPreview({ t, inputActions, useTabInfo }) {
  const surface = useRef(null), viewport = useRef(null), active = useRef(null);
  const [preset, setPreset] = useState('0'), [theme, setTheme] = useState('runtime');
  const [scale, setScale] = useState(null), [room, setRoom] = useState({ width:0,height:0 });
  const [revision, bump] = useState(0);
  const settledReload = useRef(0);
  const [drawnSize, setDrawnSize] = useState(null);
  const [status, setStatus] = useState('loading'), [stale, setStale] = useState(false);
  const [nodes, setNodes] = useState([]), [warnings, setWarnings] = useState([]);
  const [hover, setHover] = useState(null), [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState(null), [copyText, setCopyText] = useState('');
  const tab = useTabInfo().tab;
  const [width,height] = sizes[Number(preset)];
  const visibleWidth = drawnSize?.width ?? width, visibleHeight = drawnSize?.height ?? height;
  const fit = Math.max(0.01, Math.min(1, (room.width || 280) / visibleWidth, (room.height || 300) / visibleHeight));
  const actual = scale ?? fit;
  const reload = useCallback(() => bump(x => x + 1), []);
  useEffect(() => tab.actions.bindCommands({ refresh: reload }), [tab.actions, reload]);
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
  useEffect(() => {
    let cancelled = false;
    if (active.current) active.current.stage.inert = true;
    setStale(Boolean(active.current));
    setStatus('loading');
    setSelected(null);
    setHover(null);
    setFeedback(null);
    setCopyText('');
    void (async () => {
      const host = surface.current;
      if (!host) throw new Error('Preview surface is not available');
      const shadow = shadowOf(host);
      await readyEngine();
      if (cancelled || tab.signal.aborted) return;
      const stage = document.createElement('div');
      stage.className = `stage ${theme}`;
      stage.style.width = `${width}px`;
      stage.style.height = `${height}px`;
      stage.inert = true;
      const paint = document.createElement('div');
      paint.className = 'painting';
      stage.append(paint);
      shadow.append(stage);
      let result;
      let committed = false;
      try {
        const doc = parse(uxml, undefined, {resolveImport: (url, from) => url === 'sample.uss' && from === null ? uss : null});
        result = render(doc, paint, { theme, size:{width,height} });
        const mapping = nodesOf(doc, result);
        if (![...mapping.values()].some(node => node.target === 'Button#save-button')) throw new Error('Sample button did not render');
        const msgs = [...new Set([...doc.warnings, ...result.warnings].map(w => w.message))];
        const pick = (event) => {
          for (const el of event.composedPath()) {
            if (el === paint) break;
            if (!el?.getAttribute) continue;
            const key = el.getAttribute(NODE_ATTRIBUTE) ?? el.getAttribute(PART_OWNER_ATTRIBUTE);
            if (mapping.has(key)) return mapping.get(key);
          }
          return null;
        };
        const move = (event) => setHover(previous => {
          const next = pick(event);
          return previous?.id === next?.id ? previous : next;
        });
        const leave = () => setHover(null);
        const click = (event) => {
          const next = pick(event);
          if (next) { event.preventDefault(); setSelected(next); setCopyText(''); setFeedback(null); }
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
        active.current = { stage, result, mapping, overlays, release() { result.dispose(); stage.remove(); } };
        committed = true;
        prev?.release();
        setDrawnSize({width,height});
        setNodes([...mapping.values()]);
        setWarnings(msgs);
        setStale(false);
        setStatus('ready');
        mark('sample-rendered');
        if (revision > settledReload.current) {
          settledReload.current = revision;
          setFeedback({ kind:'success', text:t('preview.refreshed') });
        }
      } finally {
        if (!committed) { result?.dispose(); stage.remove(); }
      }
    })().catch(error => {
      if (cancelled || tab.signal.aborted) return;
      mark('sample-failed');
      console.error('[dsh-uxml-preview] Render failed', error);
      setStatus('error');
      setStale(Boolean(active.current));
      setFeedback({kind:'error', text:t(/wasm|webassembly|content security policy|unsafe-eval/i.test(String(error)) ? 'preview.wasmError' : 'preview.renderError')});
    });
    return () => { cancelled = true; };
    // A new theme, preset or explicit refresh changes this render's inputs.
  }, [width,height,theme,revision,tab.signal]);
  useEffect(() => {
    const current = active.current;
    const element = viewport.current;
    if (!current || !element) return;
    const overlays = current.overlays;
    const draw = () => {
      const base = current.stage.getBoundingClientRect();
      const view = element.getBoundingClientRect();
      const local = (rect) => ({ x:(rect.left-base.left)/actual, y:(rect.top-base.top)/actual, w:rect.width/actual, h:rect.height/actual });
      const target = (node) => node && current.result.elements.get(Number(node.id))?.getBoundingClientRect();
      const rects = [target(hover),target(selected)];
      rects.forEach((rect,i) => {
        const box = overlays[i]; box.hidden = !rect;
        if (!rect) return;
        const {x,y,w,h} = local(rect);
        box.style.cssText = `left:${Math.max(0,x)}px;top:${Math.max(0,y)}px;width:${Math.max(0,Math.min(w,width-x)-Math.max(0,-x))}px;height:${Math.max(0,Math.min(h,height-y)-Math.max(0,-y))}px;border-width:${2/actual}px;`;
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
  }, [hover,selected,status,actual,room,width,height]);
  useEffect(() => {
    if (!feedback || feedback.kind === 'error') return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
  const zoom = (action) => {
    if (action === 'fit') setScale(null);
    else if (action === 'actual') setScale(1);
    else setScale(Math.max(.05,Math.min(2,actual * (action === 'in' ? 1.25 : .8))));
  };
  const addRequest = () => {
    if (!selected || status !== 'ready' || stale || !tab.visible) return;
    const request = `\n${t('preview.sampleRequest')}\nTarget: ${selected.target} · sample.uxml:${selected.line}\nUSS classes: ${selected.classes.map(name => `.${name}`).join(', ') || '—'}\nLinked USS: sample.uss\nPreview: ${width} × ${height}, ${theme}\n`;
    let accepted = false;
    try {
      const span = inputActions?.captureInsertion();
      if (span) accepted = inputActions.insertText(request, { ...span, start:span.end }) === true;
    } catch { /* Preserve the request below. */ }
    setCopyText(accepted ? '' : request);
    setFeedback({kind:accepted ? 'success' : 'error', text:t(accepted ? 'preview.inserted' : 'preview.insertFailed')});
  };
  const copyRequest = async () => {
    if (!copyText) return;
    try { await navigator.clipboard.writeText(copyText); setCopyText(''); setFeedback({kind:'success',text:t('preview.copied')}); }
    catch { setFeedback({kind:'error',text:t('preview.copyFailed')}); }
  };
  const selectFromList = (id) => {
    const current = active.current;
    if (!current || status !== 'ready' || stale) return;
    setSelected(current.mapping.get(String(id)) ?? null);
    setCopyText('');
    setFeedback(null);
    const v = viewport.current;
    const box = current.result.elements.get(Number(id))?.getBoundingClientRect();
    if (!v || !box) return;
    const view = v.getBoundingClientRect();
    const reveal = (start,end,min,size) => start < min || end - start > size ? start-min : Math.max(0,end-min-size);
    v.scrollBy({ left:reveal(box.left,box.right,view.left,v.clientWidth), top:reveal(box.top,box.bottom,view.top,v.clientHeight) });
  };
  return <PreviewPane {...{t,surfaceRef:surface,viewportRef:viewport,width:visibleWidth,height:visibleHeight,scale:actual,preset,presets,theme,setPreset,setTheme,zoom,status,stale,reload,hover,selected,nodes,warnings,select:selectFromList,feedback,addRequest,copyRequest,canCopy:!!copyText,copyText}} />;
}

function GuideIcon({size=18}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 36 36"><path fill="#537aaa" fillRule="evenodd" d="M8 7h20v22H8zm2 2v18h16V9z"/><path fill="#5a9d8a" d="M12 12h12v3H12zm0 6h5v6h-5zm7 0h5v6h-5z"/></svg>;
}

mark('factory');
export const inject = ['slots','sidebarRightTabs','locale'];
export function apply(ctx) {
  mark('client-apply');
  ctx.effect(() => ctx.locale.register(ns,{en:en.ui,ko:ko.ui,zh:zh.ui}));
  const t = ctx.locale.bind(ns);
  ctx.effect(() => ctx.sidebarRightTabs.register({ id, kind, title:()=>t('preview.title'), guide:[{id:'sample',order:90,title:()=>t('preview.title'),description:()=>t('preview.guide'),icon:GuideIcon}] }));
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name:'sidebar.right.pane.tab', key:id, locale:ns },MountedPreview)));
}
