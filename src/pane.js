import React from 'react';
import paneStyles from './pane.css';

function ReloadIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FitIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M6 3H3v3m7-3h3v3m0 4v3h-3m-4 0H3v-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Button({ label, children, className = '', iconOnly = false, ...props }) {
  return (
    <button
      type="button"
      className={`uxml-pane__button ${className}`}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      {...props}
    >
      {children ?? label}
    </button>
  );
}

export function PreviewPane({
  t, surfaceRef, viewportRef, width, height, scale, fitted, preset, presets, theme,
  setPreset, setTheme, zoom, status, stale, reload, hover, selected,
  change, setChange, nodes, warnings, select, feedback, addRequest, copyRequest, canCopy, copyText,
}) {
  const id = React.useId();
  const [drawer, setDrawer] = React.useState(null);
  const statusText = t(`pane.${status}`);
  const canRequest = status === 'ready' && !stale && selected != null;
  const known = new Set(nodes.map((node) => node.id));
  const pickDrawer = (kind) => setDrawer((current) => current === kind ? null : kind);

  return (
    <section className="uxml-pane" data-uxml-step0="" data-status={status}>
      <style>{paneStyles}</style>
      <div className="uxml-pane__toolbar">
        <Button iconOnly label={t('pane.reload')} disabled={status === 'loading'} onClick={() => reload()}><ReloadIcon /></Button>
        <select className="uxml-pane__select" aria-label={t('pane.preset')} title={t('pane.preset')} value={preset} onChange={(event) => setPreset(event.currentTarget.value)}>
          {presets.map(({ id: presetId, label }) => <option key={presetId} value={presetId}>{label}</option>)}
        </select>
        <select className="uxml-pane__select" aria-label={t('pane.theme')} title={t('pane.theme')} value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
          <option value="runtime">{t('pane.runtime')}</option>
          <option value="editor">{t('pane.editor')}</option>
        </select>
        <div className="uxml-pane__zoom" role="group" aria-label={t('pane.zoom')}>
          <Button iconOnly label={t('pane.fit')} aria-pressed={fitted} onClick={() => zoom('fit')}><FitIcon /></Button>
          <Button iconOnly label={t('pane.zoomOut')} onClick={() => zoom('out')}>−</Button>
          <Button className="uxml-pane__percent" label={t('pane.actual')} title={t('pane.actual')} onClick={() => zoom('actual')}>{Math.round(scale * 100)}%</Button>
          <Button iconOnly label={t('pane.zoomIn')} onClick={() => zoom('in')}>+</Button>
        </div>
      </div>

      {stale && (
        <div className="uxml-pane__notice">
          <span role="status">{t('pane.stale')}</span>
          <Button label={t('pane.reload')} disabled={status === 'loading'} onClick={() => reload()} />
        </div>
      )}
      <div className="uxml-pane__stage">
        <div className="uxml-pane__viewport" ref={viewportRef} role="region" tabIndex={0} aria-label={t('pane.viewport')}>
          <div className="uxml-pane__sizer" style={{ width: width * scale, height: height * scale }}>
            <div className="uxml-pane__surface" ref={surfaceRef} style={{ width, height, transform: `scale(${scale})` }} />
          </div>
        </div>
        {status !== 'ready' && !stale && (
          <div className="uxml-pane__stage-state">
            <span aria-hidden="true">{statusText}</span>
            {status === 'error' && <Button label={t('pane.reload')} onClick={() => reload()} />}
          </div>
        )}
      </div>

      <div className="uxml-pane__drawer-bar">
        {[['elements', nodes.length], ['warnings', warnings.length]].map(([kind, count]) => (
          <button
            key={kind}
            type="button"
            className="uxml-pane__button uxml-pane__drawer-toggle"
            id={`${id}-${kind}-toggle`}
            aria-expanded={drawer === kind}
            aria-controls={`${id}-${kind}`}
            onClick={() => pickDrawer(kind)}
          >
            <span className="uxml-pane__chevron" aria-hidden="true" />{t(`pane.${kind}`)} <span className="uxml-pane__count" data-alert={kind === 'warnings' && count > 0 ? '' : undefined}>{count}</span>
          </button>
        ))}
        <div className="uxml-pane__status" data-status={status} role="status">
          <span className="uxml-pane__status-dot" aria-hidden="true" />
          <span className="uxml-pane__status-text">{stale ? t('pane.staleShort') : statusText}</span>
        </div>
      </div>
      <div className="uxml-pane__drawer" id={`${id}-elements`} role="region" aria-labelledby={`${id}-elements-toggle`} hidden={drawer !== 'elements'}>
        {drawer === 'elements' && (nodes.length ? (
          <ul>
            {nodes.map((node) => (
              <li key={node.id}>
                <Button
                  className="uxml-pane__node"
                  style={{ paddingInlineStart: 6 + node.depth * 12 }}
                  aria-pressed={selected?.id === node.id}
                  disabled={status !== 'ready' || stale}
                  title={node.label}
                  onClick={() => select(node.id)}
                >
                  {node.target}<span className="uxml-pane__line">L{node.line}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : <p>{t('pane.noElements')}</p>)}
      </div>
      <div className="uxml-pane__drawer" id={`${id}-warnings`} role="region" aria-labelledby={`${id}-warnings-toggle`} hidden={drawer !== 'warnings'}>
        {drawer === 'warnings' && (warnings.length ? (
          <ul>
            {warnings.map((warning) => {
              // UI Builder references carry ?fileID=…&guid=…; the file name is what a person reads.
              const name = warning.file?.split(/[?#]/)[0].split('/').pop();
              const where = name && `${name}${warning.line ? `:${warning.line}` : ''}`;
              const body = <>
                <span className="uxml-pane__warning-head"><span className="uxml-pane__badge">{warning.kind}</span>{where && <span className="uxml-pane__line" title={warning.file}>{where}</span>}</span>
                <span>{warning.message}</span>
              </>;
              return (
                <li key={warning.key} className="uxml-pane__warning">
                  {known.has(warning.node)
                    ? <Button className="uxml-pane__warning-button" disabled={status !== 'ready' || stale} title={t('pane.showElement')} onClick={() => select(warning.node)}>{body}</Button>
                    : <div className="uxml-pane__warning-button">{body}</div>}
                </li>
              );
            })}
          </ul>
        ) : <p>{t('pane.noWarnings')}</p>)}
      </div>

      <div className="uxml-pane__footer">
        <div className="uxml-pane__selection" title={selected?.label ?? hover?.label}>
          {selected ? <><span>{t('pane.selected')}:</span> {selected.label}</>
            : hover ? <><span>{t('pane.hovered')}:</span> {hover.label}</>
              : t('pane.noSelection')}
        </div>
        {selected && (
          <form className="uxml-pane__request-row" onSubmit={(event) => { event.preventDefault(); addRequest(); }}>
            <input
              className="uxml-pane__change"
              value={change}
              onChange={(event) => setChange(event.currentTarget.value)}
              placeholder={t('pane.changePlaceholder')}
              aria-label={t('pane.change')}
              disabled={!canRequest}
            />
            <button type="submit" className="uxml-pane__button uxml-pane__primary" disabled={!canRequest}>{t('pane.addRequest')}</button>
          </form>
        )}
        <div className="uxml-pane__feedback-row">
          <div className="uxml-pane__feedback" role="status" data-kind={feedback?.kind}>{feedback?.text}</div>
          {canCopy && <Button label={t('pane.copyRequest')} onClick={() => copyRequest()} />}
        </div>
        {canCopy && <textarea className="uxml-pane__copy" rows={3} readOnly aria-label={t('pane.copyRequest')} value={copyText} />}
      </div>
    </section>
  );
}
