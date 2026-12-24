import { Link } from 'react-router-dom';
import ProgressBar from '../okr/ProgressBar';
import Avatar from '../ui/Avatar';
import { PROJECT_PACE, projectPace, shortDate } from '../../utils/project';

const URGENT = { CRITICAL: { text: 'Critical', tone: 'text-bad' }, HIGH: { text: 'High', tone: 'text-warn' } };

/** One thing that moves towards an end: its name, how far it is, and one line that says how that is going. */
export function ProgressRow({ to, title, value, elapsed, bar, note, tone = 'text-fg-3', badge, people = [] }) {
  return (
    <li>
      <Link to={to} className="px-4 sm:px-5 block py-3.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-sm font-medium text-fg">{title}</span>
            {badge && <span className={`shrink-0 text-xs ${badge.tone}`}>{badge.text}</span>}
          </span>
          <span className="shrink-0 font-mono text-xs text-fg-2">{value}%</span>
        </span>
        <span className="mt-2.5 block"><ProgressBar value={value} elapsed={elapsed} tone={bar} label={`${title} progress`} /></span>
        <span className="mt-2.5 flex items-center justify-between gap-3">
          <span className={`min-w-0 truncate text-xs ${tone}`}>{note}</span>
          {people.length > 0 && (
            <span className="flex shrink-0 items-center -space-x-1.5" role="img" aria-label={`${people.length} ${people.length === 1 ? 'person' : 'people'}`}>
              {people.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} src={p.avatar} size="xs" className="ring-2 ring-canvas" />)}
              {people.length > 3 && <span className="!ml-1.5 font-mono text-2xs text-fg-3">+{people.length - 3}</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** A project on a phone. `withPeople` adds who is on it and marks the important ones. */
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
