// The tab opened without a file: list the workspace's .uxml files, open one in place, or show the sample.
import React from 'react';
import paneStyles from './pane.css';

const { useEffect, useId, useState } = React;

export function FilePicker({ t, io, onOpen, onSample }) {
  const titleId = useId(); // several picker tabs can be open at once
  const [found, setFound] = useState(null); // null while searching; { paths, more } or { error }
  const [revision, setRevision] = useState(0);
  const [openError, setOpenError] = useState(null);
  const [busy, setBusy] = useState(false); // one open at a time, so the last stat to finish cannot win over the last click
  useEffect(() => {
    const abort = new AbortController();
    setFound(null);
    setOpenError(null);
    // A superseded search must not overwrite the newer one, whether it resolves or rejects late.
    io.listUxml(abort.signal).then(
      (result) => { if (!abort.signal.aborted) setFound(result); },
      (error) => { if (!abort.signal.aborted) setFound({ error: error.message }); });
    return () => abort.abort();
  }, [io, revision]);
  const open = async (path) => {
    if (busy) return;
    setBusy(true);
    setOpenError(null);
    try { onOpen(await io.absolute(path)); } catch (error) { setOpenError(error.message); } finally { setBusy(false); }
  };
  const status = !found ? t('picker.loading') : found.error ? t('picker.error') : found.paths.length ? null : t('picker.empty');
  return <div className="uxml-pane">
    <style>{paneStyles}</style>
    <div className="uxml-picker__head">
      <h2 id={titleId} style={{ font: 'inherit', fontWeight: 600, margin: 0 }}>{t('picker.title')}</h2>
      <button type="button" className="uxml-pane__button" onClick={() => setRevision(x => x + 1)}>{t('pane.reload')}</button>
    </div>
    {status && <p className="uxml-picker__note" role="status">{status}{found?.error && <><br />{found.error}</>}</p>}
    {found?.paths?.length > 0 && <ul className="uxml-picker__list" aria-labelledby={titleId} aria-busy={busy}>
      {found.paths.map(path => {
        const cut = path.lastIndexOf('/');
        return <li key={path}><button type="button" className="uxml-picker__item" title={path} disabled={busy} onClick={() => open(path)}>
          <span className="uxml-picker__name">{path.slice(cut + 1)}</span>
          {cut > 0 && <span className="uxml-picker__dir">{path.slice(0, cut)}</span>}
        </button></li>;
      })}
    </ul>}
    {found?.more && <p className="uxml-picker__note">{t('picker.more')}</p>}
    {openError && <p className="uxml-picker__note" role="alert">{t('menu.openFailed')} {openError}</p>}
    <div className="uxml-picker__foot">
      <button type="button" className="uxml-pane__button" onClick={onSample}>{t('picker.sample')}</button>
    </div>
  </div>;
}
