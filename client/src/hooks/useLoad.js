import { useCallback, useEffect, useRef, useState } from 'react';
import useLive from './useLive';

/**
 * Loads a screen's data and keeps it current.
 *
 * `load` (memoised with useCallback) fetches and returns a function that puts the result into state. Only the newest
 * request is applied, so a slow older answer never replaces a newer one. It loads again when `load` changes and
 * when one of `areas` changes (hooks/useLive.js).
 *
 *  - loading: nothing to show yet, so show the skeleton
 *  - failed: the first load failed. Show LoadFailed, never an empty list.
 *  - refreshing: newer data is on its way and the current data stays on screen
 */
export default function useLoad(load, areas = []) {
  const [state, setState] = useState({ loading: true, failed: false, refreshing: false });
  const newest = useRef(0);

  const run = useCallback(async ({ quiet = false } = {}) => {
    const id = ++newest.current;
    if (!quiet) setState((s) => (s.failed ? { loading: true, failed: false, refreshing: false } : { ...s, refreshing: !s.loading }));
    try {
      const apply = await load();
      if (id !== newest.current) return;
      apply?.();
      setState({ loading: false, failed: false, refreshing: false });
    } catch (err) {
      if (id !== newest.current) return;
      console.error('Could not load:', err);
      // Data already on screen stays there; only a first load can fail visibly.
      setState((s) => ({ loading: false, failed: s.loading || s.failed, refreshing: false }));
    }
  }, [load]);

  useEffect(() => {
    run();
    return () => { newest.current += 1; };
  }, [run]);

  useLive(() => run({ quiet: true }), areas);

  return { ...state, reload: run };
}
