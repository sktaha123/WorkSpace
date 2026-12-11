import React from 'react';
import { Link } from 'react-router-dom';
import { Target, ListChecks } from 'lucide-react';
import ProgressBar from './ProgressBar';
import HealthBadge from './HealthBadge';
import { STATUS_LABELS, formatPct, initials } from '../../utils/okr';

export default function ObjectiveCard({ objective }) {
  const p = objective.progress;
  const count = p?.key_result_count ?? 0;
  return (
    <Link to={`/okrs/${objective.id}`} className="ws-card-interactive p-5 block focus:outline-none focus-visible:ring-4 focus-visible:ring-lime-300/60">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2">{objective.title}</h3>
        <HealthBadge health={p?.health} />
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500">
          <span>{formatPct(p?.progress_pct ?? 0)} complete</span>
          {p && <span title="Share of the cycle that has passed">{formatPct(p.elapsed_pct)} of cycle</span>}
        </div>
        <ProgressBar value={p?.progress_pct ?? 0} elapsed={p?.elapsed_pct} health={p?.health} label={`Progress of ${objective.title}`} />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500 font-medium">
        <span className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-full bg-slate-100 text-[10px] font-extrabold text-slate-600 flex items-center justify-center shrink-0" aria-hidden="true">
            {initials(objective.owner)}
          </span>
          <span className="truncate">{objective.owner?.name || 'No owner'}</span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {objective.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[objective.status]}</span>}
          <span className="flex items-center gap-1"><ListChecks className="w-3.5 h-3.5" aria-hidden="true" />{count}</span>
        </span>
      </div>
    </Link>
  );
}

export function EmptyState({ title, body, children }) {
  return (
    <div className="ws-card p-12 text-center max-w-lg mx-auto border-dashed">
      <Target className="w-12 h-12 text-slate-300 mx-auto mb-3" aria-hidden="true" />
      <h3 className="text-base font-extrabold text-slate-900 mb-1">{title}</h3>
      <p className="text-xs text-slate-500 mb-5">{body}</p>
      {children}
    </div>
  );
}
