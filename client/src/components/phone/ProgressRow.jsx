import { Link } from 'react-router-dom';
import { CornerDownRight } from 'lucide-react';
import ProgressBar from '../okr/ProgressBar';
import Avatar from '../ui/Avatar';
import { goalFigure, goalLine, hasNoTarget, healthMeta } from '../../utils/okr';
import { PROJECT_PACE, projectPace, shortDate } from '../../utils/project';

const URGENT = { CRITICAL: { text: 'Critical', tone: 'text-bad' }, HIGH: { text: 'High', tone: 'text-warn' } };

/** One thing that moves towards an end: its name, how far it is, and one line that says how that is going. Without an end, `value` is null. */
export function ProgressRow({ to, title, value, figure = `${value}%`, elapsed, bar, note, tone = 'text-fg-3', badge, people = [], supports = false }) {
  return (
    <li>
      <Link to={to} className="block px-4 py-3.5 transition-colors sm:px-5 lg:hover:bg-surface-2">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-baseline gap-2">
            {supports && <CornerDownRight className="h-3.5 w-3.5 shrink-0 self-center text-fg-3" aria-label="Supports the goal above" />}
            <span className="truncate text-base font-medium text-fg">{title}</span>
            {badge && <span className={`shrink-0 text-xs ${badge.tone}`}>{badge.text}</span>}
          </span>
          <span className="shrink-0 text-base font-medium text-fg">{figure}</span>
        </span>
        {value !== null && <span className="mt-2.5 block"><ProgressBar value={value} elapsed={elapsed} tone={bar} label={`${title} progress`} /></span>}
        <span className="mt-2.5 flex items-center justify-between gap-3">
          <span className={`min-w-0 truncate text-xs ${tone}`}>{note}</span>
          {people.length > 0 && (
            <span className="flex shrink-0 items-center -space-x-1.5" role="img" aria-label={`${people.length} ${people.length === 1 ? 'person' : 'people'}`}>
              {people.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} src={p.avatar} size="xs" className="ring-2 ring-surface" />)}
              {people.length > 3 && <span className="!ml-1.5 tabular-nums text-2xs text-fg-3">+{people.length - 3}</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** A project in a list. `withPeople` adds who is on it and marks the important ones. */
export function ProjectItem({ project, withPeople = false }) {
  const { progress, deadline, elapsed, pace } = projectPace(project);
  const { label, text } = PROJECT_PACE[pace];
  return (
    <ProgressRow
      to={`/projects/${project.id}`} title={project.name} value={Math.min(100, progress)} elapsed={pace === 'DONE' ? null : elapsed} bar="bg-fg-2"
      note={!deadline || pace === 'DONE' ? label : pace === 'OVERDUE' ? `Overdue since ${shortDate(deadline)}` : `${label}, due ${shortDate(deadline)}`}
      badge={withPeople ? URGENT[project.priority] : undefined}
      people={withPeople ? (project.members || []).map((m) => ({ id: m.user_id, name: m.profile?.name || m.profile?.username, avatar: m.profile?.avatar_url })) : undefined}
      tone={pace === 'OVERDUE' || pace === 'BEHIND' ? text : undefined}
    />
  );
}

/** A goal in a list on a phone. `supports`: it helps the goal above it. */
export function GoalItem({ goal, supports }) {
  const health = healthMeta(goal.progress?.health);
  const status = goal.status === 'DRAFT' ? ', draft' : '';
  return (
    <ProgressRow
      to={`/okrs/${goal.id}`} title={goal.title} bar={health.bar} elapsed={goal.over ? null : goal.progress?.elapsed_pct} supports={supports}
      value={hasNoTarget(goal) ? null : Math.round(Math.max(0, Math.min(100, Number(goal.progress?.progress_pct) || 0)))} figure={goalFigure(goal)}
      note={<>{goal.progress?.health && <><span className={health.text}>{health.label}</span>, </>}{goalLine(goal)}{status}</>}
      people={goal.owner?.name && goal.owner.name !== 'You' ? [{ id: goal.owner.id || goal.id, name: goal.owner.name, avatar: goal.owner.avatar_url }] : undefined}
    />
  );
}
