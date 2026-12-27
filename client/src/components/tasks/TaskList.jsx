import EmptyState from '../EmptyState';
import Avatar from '../ui/Avatar';
import SwipeRow from '../phone/SwipeRow';
import { stuckText } from '../../utils/stuck';
import DoneRows from './DoneRows';
import Mark from './Mark';
import { useAuth } from '../../context/AuthContext';
import useStages from '../../hooks/useStages';
import { money, nextStep, stageOf } from '../../utils/work';
import { dueOf, placeOf, priorityOf, subtaskCount } from './taskMeta';

function TaskRow({ task, price, open, showPerson, step, onOpen, onMove }) {
  const due = dueOf(task);
  const priority = priorityOf(task);
  const subtasks = subtaskCount(task);
  const person = task.assignee?.name || 'Unassigned';

  return (
    <SwipeRow action={step && { label: step.label, run: () => onMove(task.id, step.stage) }} className={`group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 active:bg-surface-2 sm:px-5 ${open ? 'xl:bg-surface-2' : ''}`}>
      <Mark status={task.status} />
      <span className="min-w-0 flex-1">
        {/* The whole row opens the task; the button on the right sits above it. */}
        <span className="flex min-w-0 items-baseline gap-2">
          <button type="button" onClick={() => onOpen(task.id)} aria-current={open || undefined} className="line-clamp-2 min-w-0 text-left text-base leading-snug font-medium text-fg after:absolute after:inset-0">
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
          {price && <span className="shrink-0 tabular-nums"><span aria-hidden="true">· </span>{price}</span>}
          <span className="sr-only">{priority.label} priority</span>
        </span>
      </span>
      {showPerson && (
        <span className="flex shrink-0 items-center gap-2 text-xs text-fg-3 @3xl:w-36">
          <Avatar name={person} src={task.assignee?.avatar_url} size="md" />
          <span className="hidden truncate @3xl:block">{person}</span>
        </span>
      )}
      <span className={`flex shrink-0 justify-end lg:min-w-20 @3xl:w-32 ${showPerson || !step ? 'max-lg:hidden' : ''}`}>
        {step && (
          <button type="button" onClick={() => onMove(task.id, step.stage)} className="ws-btn-secondary relative z-10 max-w-40 truncate whitespace-nowrap !px-3 !py-1.5 !text-xs" aria-label={`${step.label}: ${task.title}`}>
            {step.label}
          </button>
        )}
      </span>
    </SwipeRow>
  );
}

/** Tasks by stage, most urgent first. Finished work stays folded away until someone asks for it. */
export default function TaskList({ tasks, openId, showPerson, decides, moves, onOpen, onMove, older = 0, onOlder, empty }) {
  const { activeCompany } = useAuth();
  const stages = useStages();
  const open = stages.filter((stage) => stage.kind !== 'COMPLETED');
  const finished = stages.filter((stage) => stage.kind === 'COMPLETED');
  const at = (stage) => tasks.filter((task) => stageOf(stages, task) === stage);
  const inStage = (stage) => at(stage).sort((a, b) => String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  const row = (task) => <TaskRow key={task.id} task={task} open={task.id === openId} showPerson={showPerson} price={task.sale && money(activeCompany, task.sale.total)} step={nextStep(stages, task, decides(task), moves(task))} onOpen={onOpen} onMove={onMove} />;

  if (!tasks.length && !older) {
    return (
      <EmptyState scene="tasks" title="No tasks here" description="Work given to you shows up in this list, most urgent first." {...empty} />
    );
  }

  return (
    <div className="@container space-y-3 lg:space-y-4">
      {open.map((stage) => {
        const rows = inStage(stage);
        if (!rows.length) return null;
        return (
          <section key={stage.id} aria-label={stage.title} className="ws-section">
            <h2 className="ws-h flex items-baseline gap-2 px-4 pb-1.5 pt-4 sm:px-5 lg:pt-5">
              {stage.title} <span className="font-normal tabular-nums text-fg-3">{rows.length}</span>
            </h2>
            <ul className="ws-stagger divide-y divide-line">{rows.map(row)}</ul>
          </section>
        );
      })}
      {finished.map((stage, i) => {
        const done = at(stage);
        const more = i === finished.length - 1 ? older : 0; // of the ones from long ago only the number is known
        if (!done.length && !more) return null;
        return (
          <details key={stage.id} className="ws-section" open={done.length > 0 && done.length === tasks.length}>
            <summary className="ws-h cursor-pointer list-none px-4 py-4 sm:px-5">{stage.title}<span className="max-lg:hidden"> {done.length}{more > 0 && ' in the last 30 days'}</span></summary>
            <DoneRows as="ul" className="divide-y divide-line border-t border-line" tasks={done} row={row} older={more} onOlder={onOlder} />
          </details>
        );
      })}
    </div>
  );
}
