import { Link } from 'react-router-dom';
import { formatDate } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import { healthMeta } from '../../utils/okr';
import HealthBadge from './HealthBadge';

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
const COLUMNS = 'sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_44px_84px] sm:items-stretch sm:gap-4';

/**
 * Goals on one shared time axis. The blue line is today and runs through every row, so a bar that
 * reaches it is on pace and one that stops short is behind.
 */
export default function PaceBoard({ cycle, goals }) {
  const today = clamp(goals.find((g) => g.progress?.elapsed_pct != null)?.progress.elapsed_pct ?? cycleTiming(cycle)?.elapsed);

  return (
    <div>
      <div className={`hidden px-5 pt-3 text-[11px] text-fg-3 ${COLUMNS}`} aria-hidden="true">
        <span />
        <span className="relative block h-8">
          <span className="absolute bottom-1 left-0">{formatDate(cycle?.start_date)}</span>
          <span className="absolute bottom-1 right-0">{formatDate(cycle?.end_date)}</span>
          <span className="absolute top-0 -translate-x-1/2 rounded-[4px] bg-accent px-1.5 py-px text-[10px] font-medium text-white" style={{ left: `${Math.max(6, Math.min(94, today))}%` }}>Today</span>
        </span>
      </div>
      <ul>
        {goals.map((goal) => {
          const pct = Math.round(clamp(goal.progress?.progress_pct));
          return (
            <li key={goal.id} className="border-t border-line first:border-t-0 sm:first:border-t">
              <Link to={`/okrs/${goal.id}`} className={`block space-y-2 px-4 py-3 transition-colors hover:bg-surface-2 sm:space-y-0 sm:px-5 sm:py-0 ${COLUMNS}`}>
                <span className="block min-w-0 self-center truncate text-sm text-fg sm:py-3.5">{goal.title}</span>
                <span className="relative flex min-h-[14px] items-center" role="img" aria-label={`${pct}% done, ${Math.round(today)}% of the cycle passed`}>
                  <span className="relative block h-2.5 w-full rounded-[2px] bg-surface-3">
                    <span className={`ws-fill block h-full rounded-[2px] ${healthMeta(goal.progress?.health).bar}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="absolute -bottom-px -top-px w-0.5 bg-accent-text" style={{ left: `calc(${today}% - 1px)` }} />
                </span>
                <span className="flex items-center justify-between gap-3 sm:contents">
                  <span className="self-center font-mono text-xs text-fg-2 sm:text-right">{pct}%</span>
                  <span className="self-center sm:justify-self-start"><HealthBadge health={goal.progress?.health} /></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The blue line is today. A bar that reaches it is keeping pace.</p>
    </div>
  );
}
