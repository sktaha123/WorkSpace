import Avatar from '../ui/Avatar';
import { STAGES, dueOf, nextStep, priorityOf, subtaskCount } from './taskMeta';

function TaskRow({ task, showPerson, step, onOpen, onMove }) {
  const due = dueOf(task);
  const priority = priorityOf(task);
  const subtasks = subtaskCount(task);
  const person = task.assignee?.name || 'Unassigned';

  return (
    <li className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface active:bg-surface-2 sm:px-5">
      <span className={`h-2 w-2 shrink-0 self-start rounded-[2px] mt-[7px] ${priority.dot}`} title={`${priority.label} priority`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {/* The whole row opens the task; the button on the right sits above it. */}
        <button type="button" onClick={() => onOpen(task.id)} className="block max-w-full truncate text-left text-sm text-fg after:absolute after:inset-0">
          {task.title}
        </button>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-fg-3">
          {due && <span className={`shrink-0 ${due.late ? 'text-bad' : ''}`}>{due.text}</span>}
          {due && task.projects?.name && <span aria-hidden="true">·</span>}
          <span className="truncate">{task.projects?.name}</span>
          {subtasks.total > 0 && <span className="shrink-0"><span aria-hidden="true">· </span>{subtasks.done} of {subtasks.total} steps</span>}
          <span className="sr-only">{priority.label} priority</span>
        </span>
      </span>
      {showPerson && (
        <span className="flex shrink-0 items-center gap-2 text-xs text-fg-3 lg:w-36">
          <Avatar name={person} src={task.assignee?.avatar_url} size="sm" />
          <span className="hidden truncate lg:block">{person}</span>
        </span>
      )}
      <span className="flex shrink-0 justify-end lg:w-32">
        {step && (
          <button type="button" onClick={() => onMove(task.id, step.status)} className={`ws-btn-secondary relative z-10 !px-3 !py-1.5 !text-xs ${showPerson ? 'max-lg:hidden' : ''}`} aria-label={`${step.label}: ${task.title}`}>
            {step.label}
          </button>
        )}
      </span>
    </li>
  );
}

/** Tasks by stage, most urgent first. Finished work stays folded away until someone asks for it. */
export default function TaskList({ tasks, showPerson, decides, onOpen, onMove }) {
  const open = STAGES.filter((stage) => stage.id !== 'COMPLETED');
  const inStage = (id) => tasks.filter((task) => task.status === id)
    .sort((a, b) => String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  const done = inStage('COMPLETED');
  const row = (task) => <TaskRow key={task.id} task={task} showPerson={showPerson} step={nextStep(task, decides(task))} onOpen={onOpen} onMove={onMove} />;

  if (!tasks.length) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm font-medium text-fg">No tasks here</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-fg-3">Work given to you shows up in this list, most urgent first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 lg:-mx-5 lg:space-y-7">
      {open.map((stage) => {
        const rows = inStage(stage.id);
        if (!rows.length) return null;
        return (
          <section key={stage.id} aria-label={stage.title} className="ws-group">
            <h2 className="flex items-center gap-2 border-b border-line px-4 pb-2 pt-3 text-sm lg:pt-0 font-medium text-fg-2 sm:px-5">
              {stage.title} <span className="font-normal font-mono text-fg-3">{rows.length}</span>
            </h2>
            <ul className="ws-stagger divide-y divide-line">{rows.map(row)}</ul>
          </section>
        );
      })}
      {done.length > 0 && (
        <details open={done.length === tasks.length} className="ws-group">
          <summary className="cursor-pointer px-4 py-3 text-sm lg:pt-0 lg:pb-2 font-medium text-fg-3 hover:text-fg sm:px-5">Done {done.length}</summary>
          <ul className="divide-y divide-line border-t border-line">{done.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
