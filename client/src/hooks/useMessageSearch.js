import { useCallback, useEffect, useState } from 'react';
import API from '../services/api';
import { wordsOf } from '../utils/search';

const PAUSE_MS = 300; // after the last key
const SHORTEST = 2; // as the server asks

/**
 * Messages with the words typed: { words, state, results, more, next, retry }. `state` is 'idle' while too little is
 * typed, else 'loading', 'ready' or 'failed'. `next` adds an older page.
 */
export default function useMessageSearch(companyId, typed) {
  const words = wordsOf(typed);
  const asked = words.join(' ');
  const ready = words.join('').length >= SHORTEST;
  const [answer, setAnswer] = useState({ results: [] }); // { asked, results, before, failed, adding }
  const [attempt, setAttempt] = useState(0);
  const url = `/companies/${companyId}/communication/search`;

  useEffect(() => {
    if (!ready || !companyId) return undefined;
    let old = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await API.get(url, { params: { q: asked }, noSaved: true });
        if (!old) setAnswer({ asked, results: data.results, before: data.before });
      } catch (err) {
        console.error('Could not search:', err);
        if (!old) setAnswer({ asked, results: [], failed: true });
      }
    }, PAUSE_MS);
    return () => { old = true; clearTimeout(timer); };
  }, [ready, companyId, url, asked, attempt]);

  const { before } = answer;
  const next = useCallback(async () => {
    const mine = (change) => setAnswer((now) => (now.asked === asked && now.before === before ? change(now) : now));
    mine((now) => ({ ...now, adding: true }));
    try {
      const { data } = await API.get(url, { params: { q: asked, before }, noSaved: true });
      mine((now) => {
        const known = new Set(now.results.map((m) => m.id)); // two messages may have the very same time
        return { asked, results: [...now.results, ...data.results.filter((m) => !known.has(m.id))], before: data.before };
      });
    } catch (err) {
      console.error('Could not search further:', err);
      mine((now) => ({ ...now, adding: false }));
    }
  }, [url, asked, before]);
  const retry = useCallback(() => { setAnswer({ results: [] }); setAttempt((n) => n + 1); }, []);

  const current = answer.asked === asked;
  return {
    words,
    state: !ready ? 'idle' : !current ? 'loading' : answer.failed ? 'failed' : 'ready',
    results: current ? answer.results : [],
    more: current && Boolean(before),
    adding: Boolean(answer.adding),
    next,
    retry,
  };
}
