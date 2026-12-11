import React, { useEffect, useState } from 'react';
import { okrApi, errorMessage } from '../../services/okrApi';
import { formatValue, healthMeta } from '../../utils/okr';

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

  if (state.loading) return <p className="text-xs text-slate-400 py-2">Loading history...</p>;
  if (state.error) return <p className="text-xs text-red-600 py-2" role="alert">{state.error}</p>;
  if (state.items.length === 0) return <p className="text-xs text-slate-400 py-2">No check-ins yet.</p>;

  return (
    <ul className="divide-y divide-slate-100">
      {state.items.map((c) => (
        <li key={c.id} className="py-2.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-800">
              {formatValue(keyResult, c.value)}
              {c.confidence && <span className="ml-2 font-semibold text-slate-500">({healthMeta(c.confidence).label})</span>}
            </p>
            {c.note && <p className="text-xs text-slate-600 mt-0.5 whitespace-pre-wrap break-words">{c.note}</p>}
          </div>
          <p className="text-[11px] text-slate-400 shrink-0 text-right">
            {c.author?.name || 'Someone'}<br />{new Date(c.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </li>
      ))}
    </ul>
  );
}
