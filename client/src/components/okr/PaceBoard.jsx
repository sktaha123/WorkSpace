import { Link } from 'react-router-dom';
import { CornerDownRight } from 'lucide-react';
import { LEVEL_LABELS, STATUS_LABELS, goalFigure, goalLine, hasNoTarget, needText, periodName } from '../../utils/okr';
import Avatar from '../ui/Avatar';
import HealthBadge from './HealthBadge';
import ProgressBar from './ProgressBar';
import { GoalItem } from '../phone/ProgressRow';
import { useIsPhone } from '../../hooks/useIsPhone';

const COLUMNS = 'grid grid-cols-[minmax(0,5fr)_minmax(0,5fr)_72px_104px] items-center gap-5';

/** Who owns it, whose it is and when: the line under a goal's name. */
function Detail({ goal }) {
  const owner = goal.owner?.name || 'No owner';
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-fg-3">
      <Avatar name={owner} src={goal.owner?.avatar_url} size="xs" />
      <span className="truncate">{[owner, LEVEL_LABELS[goal.level], periodName(goal)].filter(Boolean).join(' · ')}</span>
      {goal.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[goal.status]}</span>}
    </span>
  );
}

/**
 * Goals with how far each is and how far it should be: the upright line in a bar is today.
 * beside: optional, from useBeside: a goal opens beside the list where there is room.
 * depths: optional Map of goal id to nesting level, to show which goal supports which.
 */
export default function PaceBoard({ goals, depths, detail = false, beside }) {
  const isPhone = useIsPhone();
  const marked = goals.some((g) => !g.over && g.progress?.elapsed_pct != null);
  const legend = marked && <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The upright line is where the goal should be today.</p>;

  if (isPhone) {
    return (
      <>
        <ul className="ws-stagger divide-y divide-line">
          {goals.map((goal) => <GoalItem key={goal.id} goal={goal} supports={(depths?.get(goal.id) || 0) > 0} />)}
        </ul>
        {legend}
      </>
    );
  }

  return (
    <div>
      <ul className="ws-stagger divide-y divide-line">
        {goals.map((goal) => {
          const depth = depths?.get(goal.id) || 0;
          const number = goal.keyResults?.length === 1 ? goal.keyResults[0] : null;
          const need = number && needText(number);
          return (
            <li key={goal.id}>
              <Link to={`/okrs/${goal.id}`} onClick={beside?.onLink(goal.id)} aria-current={beside?.id === goal.id || undefined} className={`px-5 py-3.5 transition-colors hover:bg-surface-2 ${beside?.id === goal.id ? 'bg-surface-2' : ''} ${COLUMNS}`}>
                <span className="flex min-w-0 items-start gap-2" style={{ paddingLeft: depth * 20 }}>
                  {depth > 0 && <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-3" aria-label="Supports the goal above" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{goal.title}</span>
                    {detail && <Detail goal={goal} />}
                  </span>
                </span>
                <span className="block min-w-0">
                  {!hasNoTarget(goal) && <ProgressBar value={goal.progress?.progress_pct} elapsed={goal.over ? null : goal.progress?.elapsed_pct} health={goal.progress?.health} label={`Progress of ${goal.title}`} />}
                  <span className="mt-2 flex justify-between gap-3 text-xs text-fg-3">
                    <span className="truncate">{goalLine(goal)}</span>
                    {need && <span className="shrink-0">{need} to get there</span>}
                  </span>
                </span>
                <span className="truncate text-right text-sm font-medium text-fg">{goalFigure(goal)}</span>
                <span>{!hasNoTarget(goal) && <HealthBadge health={goal.progress?.health} />}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {legend}
    </div>
  );
}
