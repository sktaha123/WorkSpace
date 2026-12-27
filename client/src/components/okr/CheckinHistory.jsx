import React, { useEffect, useState } from 'react';
import { okrApi, errorMessage } from '../../services/okrApi';
import { formatValue, healthMeta } from '../../utils/okr';
import { Spinner } from '../Brand';

/** Newest first. Loaded when the row is expanded; `refreshKey` reloads it after a new check-in. */
export default function CheckinHistory({ companyId, keyResult, refreshKey }) {
  const [state, setState] = useState({ loading: true, error: null, items: [] });

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    okrApi.listCheckins(companyId, keyResult.id)
      .then((r) => { if (!cancelled) setState({ loading: false, error: null, items: r.checkins || [] }); })
      .catch((err) => { if (!cancelled) setState({ loading: false, error: errorMessage(err, 'Could not load the history.'), items: [] }); });
    return () => { cancelled = true; };
  }, [companyId, keyResult.id, refreshKey]);

  if (state.loading) return <p role="status" className="flex items-center gap-2 px-4 py-4 text-xs text-fg-3"><Spinner className="w-4" /> Loading history…</p>;
  if (state.error) return <p className="text-xs text-bad py-2" role="alert">{state.error}</p>;
  if (state.items.length === 0) return <p className="text-sm text-fg-3 px-4 py-6 sm:px-5">Not updated yet.</p>;

  return (
    <ul className="divide-y divide-line">
      {state.items.map((c) => (
        <li key={c.id} className="px-4 py-3 sm:px-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg">
              {formatValue(keyResult, c.value)}
              {c.confidence && <span className="ml-2 font-semibold text-fg-3">({healthMeta(c.confidence).label})</span>}
            </p>
            {c.note && <p className="text-xs text-fg-2 mt-0.5 whitespace-pre-wrap break-words">{c.note}</p>}
          </div>
          <p className="text-2xs text-fg-3 shrink-0 text-right">
            {c.author?.name || 'Someone'}<br />{new Date(c.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </li>
      ))}
    </ul>
  );
}
