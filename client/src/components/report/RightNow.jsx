import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import Ring from '../ui/Ring';
import { STAGES } from '../tasks/taskMeta';
import { howLong } from '../../utils/report';

const COLORS = { TODO: 'var(--ws-line-strong)', IN_PROGRESS: 'var(--ws-fg-2)', REVIEW: 'var(--ws-warn)', COMPLETED: 'var(--ws-ok)' };
// The dashboard endpoint names stages its own way.
const NAMES = { TODO: 'Todo', IN_PROGRESS: 'In Progress', REVIEW: 'Under Review', COMPLETED: 'Completed' };

/** How all tasks stand at this moment, whatever period the chart shows, and what needs a look. */
export default function RightNow({ stats, distribution, isManager }) {
  const parts = STAGES.map((s) => ({ key: s.id, label: s.title, color: COLORS[s.id], value: distribution.find((d) => d.name === NAMES[s.id])?.value || 0 }));
  const time = howLong(stats.avgResolutionHours);
  const rows = [
    stats.overdueTasksCount > 0 && { label: 'Late', value: stats.overdueTasksCount, to: '/tasks', tone: 'text-bad' },
    stats.reviewSlaBreaches > 0 && { label: 'Waiting for an answer over 2 days', value: stats.reviewSlaBreaches, to: isManager ? '/verifications' : '/tasks', tone: 'text-warn' },
    time && { label: 'Average time to finish', value: time },
    isManager && { label: 'In today', value: `${stats.todayAttendanceCount ?? 0} of ${stats.totalEmployees ?? 0}`, to: '/attendance' },
  ].filter(Boolean);

  return (
    <section aria-labelledby="right-now" className="ws-section min-w-0 px-4 pb-1 pt-4 sm:px-5 sm:pt-5">
      <h2 id="right-now" className="ws-h">{isManager ? 'All tasks right now' : 'Your tasks right now'}</h2>
      {stats.totalTasks > 0 ? (
        <div className="mt-4 flex items-center gap-6">
          <Ring parts={parts} label={parts.map((p) => `${p.value} ${p.label.toLowerCase()}`).join(', ')}>
            <span className="text-[2rem] font-medium leading-none tracking-[-0.05em] text-fg">{stats.taskCompletionRate ?? 0}%</span>
            <span className="mt-1 text-xs text-fg-3">done</span>
          </Ring>
          <ul className="min-w-0 flex-1 space-y-2.5 text-sm">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                <span className="flex-1 truncate text-fg-2">{p.label}</span>
                <span className={`tabular-nums ${p.value ? 'font-semibold text-fg' : 'text-fg-3'}`}>{p.value}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="mt-2 text-sm text-fg-3">No tasks yet.</p>}
      <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
        {rows.map((row) => {
          const body = (
            <>
              <span className="flex-1 text-fg-2">{row.label}</span>
              <span className={`font-semibold tabular-nums ${row.tone || 'text-fg'}`}>{row.value}</span>
              {row.to ? <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /> : <span className="w-4 shrink-0" />}
            </>
          );
          return <li key={row.label}>{row.to ? <Link to={row.to} className="flex min-h-12 items-center gap-2 transition-opacity hover:opacity-75">{body}</Link> : <span className="flex min-h-12 items-center gap-2">{body}</span>}</li>;
        })}
      </ul>
    </section>
  );
}
