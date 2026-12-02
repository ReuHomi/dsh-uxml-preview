// shortcut: mirrors the session scope of @deepseek-ai/dsh-util-workspace-path
// (0.2.2-rc.5 file-address.ts), which a Client plugin cannot import at run time.
// Re-check it on every DSH upgrade.
const PREFIX = 'dsh-resource://file/session/';
const encode = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ':');

export function fileAddress(sessionId, path) {
  const normalized = path.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  return `${PREFIX}${encode(sessionId)}/${normalized.split('/').map(encode).join('/')}`;
}

/** `{ sessionId, path }` of a Session file address, or null. */
export function parseFileAddress(address) {
  if (typeof address !== 'string' || !address.startsWith(PREFIX)) return null;
  const end = address.search(/[?#]/);
  const [id, ...segments] = address.slice(PREFIX.length, end === -1 ? undefined : end).split('/');
  if (!id || segments.length === 0) return null;
  try {
    return { sessionId: decodeURIComponent(id), path: segments.map(decodeURIComponent).join('/') };
  } catch {
    return null; // malformed escape
  }
}

export const isUxml = (path) => /\.uxml$/i.test(path);
export const basename = (path) => path.slice(path.replace(/\\/g, '/').lastIndexOf('/') + 1) || path;
