// One subscription per currently approved file. A queued event from a retired
// subscription must not refresh the active preview.
export function createWatchRoster(watch, onChange) {
  const entries = new Map();
  let closed = false;
  function stop(key) {
    const controller = entries.get(key);
    entries.delete(key);
    controller?.abort();
  }
  return {
    replace(files) {
      if (closed) return;
      const next = new Set(files);
      const failures = [];
      for (const key of entries.keys()) if (!next.has(key)) stop(key);
      for (const key of next) {
        if (entries.has(key)) continue;
        const controller = new AbortController();
        entries.set(key, controller);
        try {
          watch(key, controller.signal, () => {
            if (entries.get(key) === controller && !controller.signal.aborted) onChange(key);
          });
        } catch (error) {
          stop(key);
          failures.push(error);
        }
      }
      // Report after registration so one bad path cannot disable later watches.
      if (failures.length) throw new AggregateError(failures, 'Failed to register file watches');
    },
    dispose() {
      closed = true;
      for (const key of entries.keys()) stop(key);
    },
  };
}
