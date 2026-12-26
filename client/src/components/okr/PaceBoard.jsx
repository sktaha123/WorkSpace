import { Link } from 'react-router-dom';
import { CornerDownRight } from 'lucide-react';
import { LEVEL_LABELS, STATUS_LABELS, formatDate, healthMeta } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import Avatar from '../ui/Avatar';
import HealthBadge from './HealthBadge';
import { GoalItem } from '../phone/ProgressRow';
import { useIsPhone } from '../../hooks/useIsPhone';

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
const COLUMNS = 'sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_44px_112px] sm:items-stretch sm:gap-4';

/** Who owns it, what level it is and how it is measured: the line under a goal's name. */
function Detail({ goal, short }) {
  const count = goal.progress?.key_result_count ?? 0;
  const owner = goal.owner?.name || 'No owner';
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-fg-3">
      <Avatar name={owner} size="xs" />
      <span className="truncate">{owner}</span>
      {!short && <span aria-hidden="true">·</span>}
      {!short && <span className="whitespace-nowrap">{LEVEL_LABELS[goal.level]}</span>}
      <span aria-hidden="true">·</span>
      <span className="whitespace-nowrap">{count === 0 ? 'No key results yet' : `${count} key ${count === 1 ? 'result' : 'results'}`}</span>
      {goal.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[goal.status]}</span>}
    </span>
  );
}

/**
 * Goals on one shared time axis. The today line runs through every row, so a bar that
 * reaches it is on pace and one that stops short is behind.
 * beside: optional, from useBeside: a goal opens beside the list where there is room.
 * depths: optional Map of goal id to nesting level, to show which goal supports which.
 */
export default function PaceBoard({ cycle, goals, depths, detail = false, beside }) {
  const isPhone = useIsPhone();
  const today = clamp(goals.find((g) => g.progress?.elapsed_pct != null)?.progress.elapsed_pct ?? cycleTiming(cycle)?.elapsed);

  if (isPhone) {
    return (
      <>
        <ul className="ws-stagger divide-y divide-line">
          {goals.map((goal) => <GoalItem key={goal.id} goal={goal} elapsed={today} supports={(depths?.get(goal.id) || 0) > 0} />)}
        </ul>
        <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The upright line is today.</p>
      </>
    );
  }

  return (
    <div>
      <div className={`hidden px-5 pt-3 text-2xs text-fg-3 ${COLUMNS}`} aria-hidden="true">
        <span />
        <span className="relative block h-10">
          <span className="absolute bottom-1 left-0">{formatDate(cycle?.start_date)}</span>
          <span className="absolute bottom-1 right-0">{formatDate(cycle?.end_date)}</span>
          <span className="absolute top-0 -translate-x-1/2 rounded-[4px] bg-inverse px-1.5 py-px text-2xs font-medium text-inverse-fg" style={{ left: `${Math.max(6, Math.min(94, today))}%` }}>Today</span>
        </span>
      </div>
      <ul className="ws-stagger border-t border-line">
        {goals.map((goal) => {
          const pct = Math.round(clamp(goal.progress?.progress_pct));
          const depth = depths?.get(goal.id) || 0;
          return (
            <li key={goal.id} className="border-t border-line first:border-t-0">
              <Link to={`/okrs/${goal.id}`} onClick={beside?.onLink(goal.id)} aria-current={beside?.id === goal.id || undefined} className={`block space-y-2 px-4 py-3 transition-colors hover:bg-surface-2 ${beside?.id === goal.id ? 'bg-surface-2' : ''} sm:space-y-0 sm:px-5 sm:py-0 ${COLUMNS}`}>
                <span className="flex min-w-0 items-start gap-2 self-center sm:py-3" style={{ paddingLeft: depth * 20 }}>
                  {depth > 0 && <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-3" aria-label="Supports the goal above" />}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm text-fg ${depth === 0 && depths ? 'font-medium' : ''}`}>{goal.title}</span>
                    {detail && <Detail goal={goal} short={Boolean(beside?.id)} />}
                  </span>
                </span>
                <span className="relative flex min-h-[14px] items-center" role="img" aria-label={`${pct}% done, ${Math.round(today)}% of the cycle passed`}>
                  <span className="relative block h-2.5 w-full rounded-[2px] bg-surface-3">
                    <span className={`ws-fill block h-full rounded-[2px] ${healthMeta(goal.progress?.health).bar}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="ws-today absolute -bottom-px -top-px w-0.5 bg-fg ring-1 ring-surface" style={{ left: `calc(${today}% - 1px)` }} />
                </span>
                <span className="flex items-center justify-between gap-3 sm:contents">
                  <span className="self-center tabular-nums text-xs text-fg-2 sm:text-right">{pct}%<span className="font-sans text-fg-3 sm:hidden"> done, {Math.round(today)}% of the time gone</span></span>
                  <span className="self-center sm:justify-self-start"><HealthBadge health={goal.progress?.health} /></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The upright line is today. A bar that reaches it is keeping pace.</p>
    </div>
  );
}
