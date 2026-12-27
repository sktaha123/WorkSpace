import { useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import useStages from '../../hooks/useStages';
import { stageOf } from '../../utils/work';
import { dueOf } from '../tasks/taskMeta';

const FIRST = 6;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The projects and tasks that help a goal. `counts`: finishing them is what fills the goal. */
export default function GoalWork({ work, counts }) {
  const stages = useStages();
  const [all, setAll] = useState(false);
  const { projects, projectCount, taskCount, doneCount, lateCount } = work;
  const rank = (t) => (t.status === 'COMPLETED' ? 2 : dueOf(t)?.late ? 0 : 1);
  const tasks = [...work.tasks].sort((a, b) => rank(a) - rank(b) || String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  const shown = all ? tasks : tasks.slice(0, FIRST);
  const hidden = taskCount - tasks.length;
  const nameOf = (id) => projects.find((p) => p.id === id)?.name;

  return (
    <section aria-labelledby="work-heading" className="space-y-3">
      <h2 id="work-heading" className="ws-h">Work behind this goal</h2>
      {projectCount === 0 && taskCount === 0 ? (
        <div className="ws-section p-8 text-center">
          <p className="mb-1 text-sm font-semibold text-fg">No work linked yet</p>
          <p className="text-xs text-fg-3">Edit a project or open a task, then choose this goal. Its work shows up here.</p>
        </div>
      ) : (
        <div className="ws-section divide-y divide-line">
          <div className="px-4 pb-4 sm:px-5">
            <p className="text-2xl font-semibold tabular-nums text-fg">{taskCount ? `${doneCount} of ${count(taskCount, 'task')} done` : 'No tasks yet'}</p>
            <p className="mt-1 text-xs text-fg-3">
              {lateCount > 0 && <span className="text-bad">{lateCount} late. </span>}
              {counts ? 'The goal fills as this work is finished.' : 'The goal has a number of its own. This is the work that helps it.'}
            </p>
          </div>
          {projects.map((p) => (
            <Link key={p.id} to={`/projects/${p.id}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2 sm:px-5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                <span className="block text-xs text-fg-3">Project</span>
              </span>
              <span className="shrink-0 tabular-nums text-xs text-fg-2">{p.progress || 0}%</span>
            </Link>
          ))}
          {shown.map((t) => {
            const due = t.status === 'COMPLETED' ? null : dueOf(t);
            const stage = stageOf(stages, t);
            const project = nameOf(t.project_id);
            return (
              <Link key={t.id} to="/tasks" state={{ openTask: t.id }} className="flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 sm:px-5">
                <span className={`h-2 w-2 shrink-0 rounded-[2px] ${stage.bar}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{t.title}</span>
                  {(project || due) && (
                    <span className="block truncate text-xs text-fg-3">
                      {project}{project && due ? ' · ' : ''}{due && <span className={due.late ? 'text-bad' : ''}>{due.text}</span>}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-fg-2">{stage.title}</span>
                {t.assignee && <Avatar name={t.assignee.name} src={t.assignee.avatar_url} size="sm" />}
              </Link>
            );
          })}
          {tasks.length > FIRST && (
            <button type="button" onClick={() => setAll(!all)} className="block min-h-11 w-full px-4 text-left text-xs font-medium text-fg-2 hover:text-fg sm:px-5">
              {all ? 'Show fewer' : `Show all ${tasks.length} tasks`}
            </button>
          )}
          {hidden > 0 && <p className="px-4 py-3 text-xs text-fg-3 sm:px-5">{tasks.length ? 'And ' : ''}{count(hidden, tasks.length ? 'more task' : 'task')} given to other people.</p>}
        </div>
      )}
    </section>
  );
}
