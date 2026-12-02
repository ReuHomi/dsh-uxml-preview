import React from 'react';
import paneStyles from './pane.css';

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <rect x="3.25" y="4.25" width="17.5" height="15.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.75 8.25h16.5M10 8.75v10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11.75" y="10" width="6.75" height="7.5" rx="1" fill="currentColor" fillOpacity=".26" />
      <path d="M6.1 11.5h1.6m-1.6 3h1.6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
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
  t, surfaceRef, viewportRef, width, height, scale, preset, presets, theme,
  setPreset, setTheme, zoom, status, stale, reload, hover, selected, nodes,
  warnings, select, feedback, addRequest, copyRequest, canCopy, copyText,
}) {
  const id = React.useId();
  const logoRef = React.useRef(null);
  const elementDrawerButtonRef = React.useRef(null);
  const warningsDrawerButtonRef = React.useRef(null);
  const [actionsOpen, setActionsOpen] = React.useState(false);
  const [drawer, setDrawer] = React.useState(null);
  const statusText = t(`pane.${status}`);
  const canRequest = status === 'ready' && !stale && selected != null;
  const zoomPercent = `${Math.round(scale * 100)}%`;
  const pickDrawer = (kind) => setDrawer((current) => current === kind ? null : kind);

  function revealDrawer(kind, buttonRef) {
    setActionsOpen(false);
    setDrawer(kind);
    buttonRef.current?.focus();
  }

  function dismissActions(event) {
    if (actionsOpen && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setActionsOpen(false);
      logoRef.current?.focus();
    }
  }

  return (
    <section className="uxml-pane" data-uxml-step0="" data-status={status}>
      <style>{paneStyles}</style>
      <div className="uxml-pane__toolbar">
        <div
          className="uxml-pane__actions"
          onKeyDown={dismissActions}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setActionsOpen(false);
          }}
        >
          <button
            ref={logoRef}
            type="button"
            className="uxml-pane__button uxml-pane__logo"
            aria-label={t('pane.actions')}
            title={t('pane.actions')}
            aria-expanded={actionsOpen}
            aria-controls={`${id}-actions`}
            onClick={() => setActionsOpen((open) => !open)}
          >
            <GridIcon />
          </button>
          <div id={`${id}-actions`} className="uxml-pane__action-items" hidden={!actionsOpen}>
            <Button label={t('pane.reload')} disabled={status === 'loading'} onClick={() => {
              setActionsOpen(false);
              logoRef.current?.focus();
              reload();
            }} />
            <Button label={t('pane.elements')} onClick={() => revealDrawer('elements', elementDrawerButtonRef)} />
            <Button label={t('pane.warnings')} onClick={() => revealDrawer('warnings', warningsDrawerButtonRef)} />
          </div>
        </div>
        <select className="uxml-pane__select" aria-label={t('pane.preset')} title={t('pane.preset')} value={preset} onChange={(event) => setPreset(event.currentTarget.value)}>
          {presets.map(({ id: presetId, label }) => <option key={presetId} value={presetId}>{label}</option>)}
        </select>
        <div className="uxml-pane__zoom" title={zoomPercent}>
          <Button iconOnly label={t('pane.fit')} onClick={() => zoom('fit')}><FitIcon /></Button>
          <Button iconOnly label={t('pane.zoomOut')} onClick={() => zoom('out')}>−</Button>
          <Button iconOnly label={t('pane.zoomIn')} onClick={() => zoom('in')}>+</Button>
          <Button iconOnly label={t('pane.actual')} onClick={() => zoom('actual')}>1:1</Button>
        </div>
        <select className="uxml-pane__select" aria-label={t('pane.theme')} title={t('pane.theme')} value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
          <option value="runtime">{t('pane.runtime')}</option>
          <option value="editor">{t('pane.editor')}</option>
        </select>
        <div className="uxml-pane__status" data-status={status} title={statusText} role="status">
          <span className="uxml-pane__status-dot" aria-hidden="true" />
          <span className="uxml-pane__sr-only">{statusText}</span>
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
        <button
          type="button"
          ref={elementDrawerButtonRef}
          className="uxml-pane__button uxml-pane__drawer-toggle"
          id={`${id}-elements-toggle`}
          aria-expanded={drawer === 'elements'}
          aria-controls={`${id}-elements`}
          onClick={() => pickDrawer('elements')}
        >
          <span className="uxml-pane__chevron" aria-hidden="true" />{t('pane.elements')} <span className="uxml-pane__count">{nodes.length}</span>
        </button>
        <button
          type="button"
          ref={warningsDrawerButtonRef}
          className="uxml-pane__button uxml-pane__drawer-toggle"
          id={`${id}-warnings-toggle`}
          aria-expanded={drawer === 'warnings'}
          aria-controls={`${id}-warnings`}
          onClick={() => pickDrawer('warnings')}
        >
          <span className="uxml-pane__chevron" aria-hidden="true" />{t('pane.warnings')} <span className="uxml-pane__count">{warnings.length}</span>
        </button>
      </div>
      <div
        className="uxml-pane__drawer"
        id={`${id}-elements`}
        role="region"
        aria-labelledby={`${id}-elements-toggle`}
        hidden={drawer !== 'elements'}
        tabIndex={0}
      >
        {drawer === 'elements' && (nodes.length ? (
          <ul>
            {nodes.map((node) => (
              <li key={node.id}>
                <Button
                  className="uxml-pane__node"
                  aria-pressed={selected?.id === node.id}
                  disabled={status !== 'ready' || stale}
                  title={node.label}
                  label={node.label}
                  onClick={() => select(node.id)}
                />
              </li>
            ))}
          </ul>
        ) : <p>{t('pane.noElements')}</p>)}
      </div>
      <div
        className="uxml-pane__drawer"
        id={`${id}-warnings`}
        role="region"
        aria-labelledby={`${id}-warnings-toggle`}
        hidden={drawer !== 'warnings'}
        tabIndex={0}
      >
        {drawer === 'warnings' && (warnings.length ? (
          <ul>{warnings.map((warning, index) => <li key={index} className="uxml-pane__warning">{warning}</li>)}</ul>
        ) : <p>{t('pane.noWarnings')}</p>)}
      </div>

      <div className="uxml-pane__footer">
        <div className="uxml-pane__request-row">
          <div className="uxml-pane__selection" title={selected?.label ?? hover?.label}>
            {selected ? <><span>{t('pane.selected')}:</span> {selected.label}</>
              : hover ? <><span>{t('pane.hovered')}:</span> {hover.label}</>
                : t('pane.noSelection')}
          </div>
          <Button className="uxml-pane__primary" label={t('pane.addRequest')} disabled={!canRequest} onClick={() => addRequest()} />
        </div>
        <div className="uxml-pane__feedback-row">
          <div className="uxml-pane__feedback" role="status" data-kind={feedback?.kind}>{feedback?.text}</div>
          {canCopy && <Button label={t('pane.copyRequest')} onClick={() => copyRequest()} />}
        </div>
        {canCopy && <textarea rows={2} readOnly aria-label={t('pane.copyRequest')} value={copyText} style={{width:'100%',boxSizing:'border-box'}} />}
      </div>
    </section>
  );
}
