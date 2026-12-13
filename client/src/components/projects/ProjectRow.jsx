import { Link } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import ProgressBar from '../okr/ProgressBar';

const DAY = 86400000;
const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** One project: what it is, then progress against the share of its time that has passed. */
export default function ProjectRow({ project }) {
  const progress = Math.round(Number(project.calculatedProgress || project.progress || 0));
  const deadline = project.due_date || project.deadline;
  const start = project.created_at;
  const elapsed = deadline && start
    ? Math.max(0, Math.min(100, ((Date.now() - new Date(start)) / Math.max(DAY, new Date(deadline) - new Date(start))) * 100))
    : null;
  const count = project.tasks?.length || 0;
  const late = deadline && progress < 100 && String(deadline).slice(0, 10) < new Date().toLocaleDateString('en-CA');
  const urgent = project.priority === 'CRITICAL' || project.priority === 'HIGH';

  return (
    <li>
      <Link to={`/projects/${project.id}`} className="grid gap-3 px-4 py-4 transition-colors hover:bg-surface-2 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_48px] lg:items-center lg:gap-6">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-fg">{project.name}</span>
            {urgent && <span className={`ws-badge ${project.priority === 'CRITICAL' ? 'ws-badge-red' : 'ws-badge-amber'}`}>{project.priority === 'CRITICAL' ? 'Critical' : 'High'}</span>}
          </span>
          <span className="mt-0.5 block truncate text-xs text-fg-3">{project.description || 'No description.'}</span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-fg-3">
            <span>{count} task{count === 1 ? '' : 's'}</span>
            {Number(project.budget) > 0 && <span className="font-mono">${Number(project.budget).toLocaleString()}</span>}
          </span>
          {project.members?.length > 0 && (
            <span className="mt-2 flex items-center -space-x-1.5">
              {project.members.slice(0, 5).map((m) => <Avatar key={m.user_id} name={m.profile?.name || m.profile?.username} src={m.profile?.avatar_url} size="xs" className="ring-2 ring-surface" />)}
              <span className="!ml-2 text-[11px] text-fg-3">{project.members.length} {project.members.length === 1 ? 'person' : 'people'}</span>
            </span>
          )}
        </span>
        <span className="block">
          <ProgressBar value={progress} elapsed={elapsed} tone="bg-fg-2" label={`${project.name} progress`} />
          <span className="mt-2 flex justify-between gap-2 text-[11px] text-fg-3">
            <span>{start ? `Started ${shortDate(start)}` : ''}</span>
            <span className={late ? 'font-medium text-bad' : ''}>{deadline ? `${late ? 'Overdue, was due' : 'Due'} ${shortDate(deadline)}` : 'No deadline'}</span>
          </span>
        </span>
        <span className="font-mono text-xs text-fg-2 lg:text-right">{progress}%</span>
      </Link>
    </li>
  );
}
