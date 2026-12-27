import useFeatures from '../../hooks/useFeatures';
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { WriteIcon } from '../Icons';
import SidePanel from '../ui/SidePanel';
import GoalSelect from '../okr/GoalSelect';
import MoreMenu from '../ui/MoreMenu';
import Avatar from '../ui/Avatar';
import { repeatText } from '../../utils/repeat';
import WorkPhotos from '../photos/WorkPhotos';
import TaskReceipt from '../receipts/TaskReceipt';
import { stuckText } from '../../utils/stuck';
import { useAuth } from '../../context/AuthContext';
import ContactLinks from '../customers/ContactLinks';
import { usePermissions } from '../../hooks/usePermissions';
import SentBack from './SentBack';
import TaskNotes from './TaskNotes';
import TaskExtras from '../work/TaskExtras';
import useStages from '../../hooks/useStages';
import { nextStep, stageOf } from '../../utils/work';
import { dueOf, priorityOf, subtaskCount, tickedAt } from './taskMeta';

/**
 * One task: what it is, where it stands and its steps. Beside the list on a computer, a sheet on phones.
 * `decides`: approves this work. `moves`: may change where it stands. The others say what else this person may do with it.
 */
export default function TaskPanel({ task: current, company, decides, moves, canEdit, canDelete, canSend, isMine, onEdit, onStuck, onGoOn, onPhoto, onClose, onGoal, onMove, onAddSubtask, onToggleSubtask, onDeleteSubtask, onDelete, onChanged }) {
  const has = useFeatures();
  const all = useStages();
  const { mayAll } = usePermissions();
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => { setTitle(''); }, [current?.id]);

  if (!current) return null;
  const task = current;
  const due = dueOf(task);
  const priority = priorityOf(task);
  const { done, total } = subtaskCount(task);
  const step = nextStep(all, task, decides, moves);
  const mustTick = Boolean(task.permissions?.requires_steps) && total > 0;
  // Someone else's work is only to look at. Approved work stays as it was, and once sent, steps that are a rule are part of the proof.
  const locked = !moves || (task.status === 'COMPLETED' && !decides) || (mustTick && !decides && task.status === 'REVIEW');
  const canLink = canEdit || Boolean(task.permissions?.can_edit_task); // as for editing the task (the server decides)
  // Only someone who may approve this work can put it in Done.
  const stages = !decides && task.status === 'COMPLETED' ? [stageOf(all, task)] : all.filter((s) => decides || s.kind !== 'COMPLETED');
  const working = ['TODO', 'IN_PROGRESS'].includes(task.status);

  const add = async (e) => {
    e.preventDefault();
    const text = title.trim();
    if (!text || adding) return;
    setAdding(true);
    await onAddSubtask(task.id, text);
    setAdding(false);
    setTitle('');
    inputRef.current?.focus();
  };

  return (
    <SidePanel
      onClose={onClose}
      title={task.projects?.name || 'Task'}
      footer={step && <button type="button" onClick={() => onMove(task.id, step.stage)} className="ws-btn-primary">{step.label}</button>}
    >
      <div className="space-y-6">
        <div>
          <div className="flex items-start justify-between gap-4">
            <h3 className="min-w-0 break-words text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{task.title}</h3>
            <MoreMenu label="More for this task" items={[
              canEdit && task.status !== 'COMPLETED' && { label: 'Edit task', icon: WriteIcon, onClick: onEdit },
              canDelete && { label: 'Delete', icon: Trash2, onClick: () => onDelete(task), danger: true },
            ]} />
          </div>
          {task.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg-2">{task.description}</p>}
          {task.goal && !task.goal.hidden && has('GOALS') && (
            <Link to={`/okrs/${task.goal.id}`} className="mt-3 block text-sm text-fg-3 hover:text-fg">Helps the goal <span className="font-medium text-fg-2">{task.goal.title}</span></Link>
          )}
        </div>

        <SentBack task={task} />

        {task.stuck_reason ? (
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 break-words text-sm text-warn">Stuck: {stuckText(task)}</p>
            {isMine && <button type="button" onClick={() => onGoOn(task)} className="ws-btn-secondary shrink-0">I can continue</button>}
          </div>
        ) : isMine && ['TODO', 'IN_PROGRESS'].includes(task.status) && (
          <button type="button" onClick={() => onStuck(task)} className="ws-btn-secondary">I&apos;m stuck</button>
        )}

        <dl className="divide-y divide-line border-y border-line text-sm">
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3"><label htmlFor="task-status">Stage</label></dt>
            <dd>
              <select id="task-status" value={stageOf(all, task).id} onChange={(e) => onMove(task.id, e.target.value)} disabled={!moves || stages.length < 2} className="cursor-pointer disabled:cursor-default rounded-lg bg-surface-2 px-3 py-1.5 text-sm text-fg">
                {stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </dd>
          </div>
          {task.customer && (
            <div className="py-3">
              <div className="flex items-center justify-between gap-4">
                <dt className="shrink-0 text-fg-3">Customer</dt>
                <dd className="min-w-0 break-words text-right text-fg">{task.customer_id && mayAll('CUSTOMERS_SEE') ? <Link to={`/customers/${task.customer_id}`} className="underline decoration-line-strong underline-offset-4 hover:decoration-fg">{task.customer}</Link> : task.customer}</dd>
              </div>
              {(task.contact?.phone || task.contact?.address) && (
                <>
                  {task.contact.address && <dd className="mt-1.5 whitespace-pre-line break-words text-right text-xs text-fg-3">{task.contact.address}</dd>}
                  <dd><ContactLinks name={task.customer} {...task.contact} className="mt-3" /></dd>
                </>
              )}
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">Assigned to</dt>
            <dd className="flex items-center gap-2 text-fg"><Avatar name={task.assignee?.name || 'Unassigned'} src={task.assignee?.avatar_url} size="xs" />{task.assignee?.name || 'Unassigned'}</dd>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">Due</dt>
            <dd className={due?.late ? 'text-bad' : 'text-fg'}>{due ? due.text.replace(/^Due /, '').replace(/^t/, 'T') : 'No date'}</dd>
          </div>
          <TaskExtras key={task.id} task={task} canPrice={canEdit || (working && canLink)} canFill={canEdit || (working && (isMine || task.created_by === user?.id || task.assigned_to === user?.id))} onChanged={onChanged} />
          {task.repeat && (
            <div className="flex min-h-12 items-center justify-between gap-4">
              <dt className="text-fg-3">Repeats</dt>
              <dd className="text-right text-fg">{task.repeat.paused ? 'Paused' : repeatText(task.repeat)}</dd>
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">Priority</dt>
            <dd className="flex items-center gap-2 text-fg"><span className={`h-2 w-2 rounded-[2px] ${priority.dot}`} />{priority.label}</dd>
          </div>
          {canLink && (
            <GoalSelect
              key={task.id} id="task-goal" companyId={company.id} value={task.objective_id} current={task.objective_id ? task.goal : null} inherited={task.projects?.objective_id}
              onChange={(goalId) => onGoal(task.id, goalId)}
              className="min-w-0 max-w-full cursor-pointer truncate rounded-lg bg-surface-2 px-3 py-1.5 text-sm text-fg"
              render={(select) => (
                <div className="flex min-h-12 items-center justify-between gap-4">
                  <dt className="shrink-0 text-fg-3"><label htmlFor="task-goal">Goal</label></dt>
                  <dd className="flex min-w-0 justify-end">{select}</dd>
                </div>
              )}
            />
          )}
        </dl>

        {task.permissions?.requires_proof_of_work && task.status !== 'COMPLETED' && (
          <p className="text-sm text-fg-3">This task needs a photo of the finished work before it can be approved.</p>
        )}

        {(task.photos?.length > 0 || (isMine && task.permissions?.requires_proof_of_work && ['TODO', 'IN_PROGRESS'].includes(task.status))) && (
          <section aria-labelledby="task-photos">
            <h4 id="task-photos" className="mb-2 text-sm font-medium text-fg">Photos</h4>
            {task.photos?.length > 0 && <WorkPhotos key={task.photos.length} companyId={company.id} taskId={task.id} />}
            {isMine && ['TODO', 'IN_PROGRESS'].includes(task.status) && <button type="button" onClick={() => onPhoto(task)} className="ws-btn-secondary mt-3">Add a photo</button>}
          </section>
        )}

        {canSend && task.status === 'COMPLETED' && <TaskReceipt key={task.id} company={company} task={task} />}

        <section aria-labelledby="task-steps">
          <h4 id="task-steps" className="text-sm font-medium text-fg">Steps {total > 0 && <span className="font-normal text-fg-3">{done} of {total}</span>}</h4>
          {mustTick && !['REVIEW', 'COMPLETED'].includes(task.status) && <p className="mt-0.5 text-xs text-fg-3">All of them must be ticked before the work is sent.</p>}
          <ul className="mt-2">
            {(task.subtasks || []).map((subtask) => (
              <li key={subtask.id} className="group flex min-h-11 items-center gap-3 border-b border-line">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 text-sm">
                  <input type="checkbox" checked={subtask.status === 'COMPLETED'} disabled={locked} onChange={() => onToggleSubtask(subtask.id, subtask.status)} className="h-[18px] w-[18px] shrink-0 accent-accent" />
                  <span className={subtask.status === 'COMPLETED' ? 'text-fg-3 line-through' : 'text-fg'}>{subtask.title}</span>
                </label>
                {subtask.status === 'COMPLETED' && <span className="shrink-0 tabular-nums text-xs text-fg-3">{tickedAt(subtask)}</span>}
                {(decides || canEdit || subtask.created_by === user?.id) && !locked && <button type="button" onClick={() => onDeleteSubtask(subtask.id)} className="rounded-md p-2 text-fg-3 hover:text-bad focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100" aria-label={`Delete ${subtask.title}`}>
                  <X className="h-4 w-4" />
                </button>}
              </li>
            ))}
          </ul>
          {!locked && <form onSubmit={add} className="flex min-h-11 items-center gap-3">
            <Plus className="h-[18px] w-[18px] shrink-0 text-fg-3" aria-hidden="true" />
            <input ref={inputRef} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Add a step" aria-label="Add a step" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-fg outline-none placeholder:text-fg-3 focus-visible:!outline-none" />
            {title.trim() && <button type="submit" disabled={adding} className="text-sm font-medium text-accent-text">Add</button>}
          </form>}
        </section>

        <TaskNotes key={task.id} companyId={company.id} taskId={task.id} />
      </div>
    </SidePanel>
  );
}
