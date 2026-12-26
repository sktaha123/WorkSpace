import EmptyState from '../EmptyState';
import Avatar from '../ui/Avatar';
import SwipeRow from '../phone/SwipeRow';
import { stuckText } from '../../utils/stuck';
import DoneRows from './DoneRows';
import { STAGES, dueOf, nextStep, placeOf, priorityOf, subtaskCount } from './taskMeta';

function TaskRow({ task, open, showPerson, step, onOpen, onMove }) {
  const due = dueOf(task);
  const priority = priorityOf(task);
  const subtasks = subtaskCount(task);
  const person = task.assignee?.name || 'Unassigned';

  return (
    <SwipeRow action={step && { label: step.label, run: () => onMove(task.id, step.status) }} className={`group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface active:bg-surface-2 sm:px-5 ${open ? 'xl:bg-surface-2' : ''}`}>
      <span className={`h-2 w-2 shrink-0 self-start rounded-[2px] mt-[7px] max-lg:hidden ${priority.dot}`} title={`${priority.label} priority`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {/* The whole row opens the task; the button on the right sits above it. */}
        <span className="flex min-w-0 items-baseline gap-2">
          <button type="button" onClick={() => onOpen(task.id)} aria-current={open || undefined} className="block min-w-0 truncate text-left text-sm text-fg after:absolute after:inset-0">
            {task.title}
          </button>
          {priority.text && <span className={`shrink-0 text-xs lg:hidden ${priority.text}`} aria-hidden="true">{priority.label}</span>}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-fg-3">
          {task.stuck_reason && <span className="min-w-0 truncate text-warn">Stuck: {stuckText(task)}</span>}
          {task.stuck_reason && due && <span aria-hidden="true">·</span>}
          {due && <span className={`shrink-0 ${due.late ? 'text-bad' : ''}`}>{due.text}</span>}
          {due && placeOf(task) && <span aria-hidden="true">·</span>}
          <span className="truncate">{placeOf(task)}</span>
          {subtasks.total > 0 && <span className="shrink-0"><span aria-hidden="true">· </span>{subtasks.done} of {subtasks.total} steps</span>}
          <span className="sr-only">{priority.label} priority</span>
        </span>
      </span>
      {showPerson && (
        <span className="flex shrink-0 items-center gap-2 text-xs text-fg-3 @3xl:w-36">
          <Avatar name={person} src={task.assignee?.avatar_url} size="sm" />
          <span className="hidden truncate @3xl:block">{person}</span>
        </span>
      )}
      <span className={`flex shrink-0 justify-end lg:w-20 @3xl:w-32 ${showPerson || !step ? 'max-lg:hidden' : ''}`}>
        {step && (
          <button type="button" onClick={() => onMove(task.id, step.status)} className="ws-btn-secondary relative z-10 !px-3 !py-1.5 !text-xs" aria-label={`${step.label}: ${task.title}`}>
            {step.label}
          </button>
        )}
      </span>
    </SwipeRow>
  );
}

/** Tasks by stage, most urgent first. Finished work stays folded away until someone asks for it. */
export default function TaskList({ tasks, openId, showPerson, decides, onOpen, onMove, older = 0, onOlder, empty }) {
  const open = STAGES.filter((stage) => stage.id !== 'COMPLETED');
  const inStage = (id) => tasks.filter((task) => task.status === id)
    .sort((a, b) => String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  const done = tasks.filter((task) => task.status === 'COMPLETED');
  const row = (task) => <TaskRow key={task.id} task={task} open={task.id === openId} showPerson={showPerson} step={nextStep(task, decides(task))} onOpen={onOpen} onMove={onMove} />;

  if (!tasks.length && !older) {
    return (
      <EmptyState scene="tasks" title="No tasks here" description="Work given to you shows up in this list, most urgent first." {...empty} />
    );
  }

  return (
    <div className="@container ws-section space-y-7">
      {open.map((stage) => {
        const rows = inStage(stage.id);
        if (!rows.length) return null;
        return (
          <section key={stage.id} aria-label={stage.title}>
            <h2 className="flex items-center gap-2 border-b border-line px-4 pb-2 text-sm font-medium text-fg-2 sm:px-5">
              {stage.title} <span className="font-normal tabular-nums text-fg-3 max-lg:hidden">{rows.length}</span>
            </h2>
            <ul className="ws-stagger divide-y divide-line">{rows.map(row)}</ul>
          </section>
        );
      })}
      {(done.length > 0 || older > 0) && (
        <details open={done.length > 0 && done.length === tasks.length}>
          <summary className="cursor-pointer px-4 pb-2 text-sm font-medium text-fg-3 hover:text-fg sm:px-5">Done<span className="max-lg:hidden"> {done.length}{older > 0 && ' in the last 30 days'}</span></summary>
          <DoneRows as="ul" className="divide-y divide-line border-t border-line" tasks={done} row={row} older={older} onOlder={onOlder} />
        </details>
      )}
    </div>
  );
}
