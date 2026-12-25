import useFeatures from '../../hooks/useFeatures';
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { WriteIcon } from '../Icons';
import Modal from '../Modal';
import GoalSelect from '../okr/GoalSelect';
import Avatar from '../ui/Avatar';
import { repeatText } from '../../utils/repeat';
import WorkPhotos from '../photos/WorkPhotos';
import TaskReceipt from '../receipts/TaskReceipt';
import { stuckText } from '../../utils/stuck';
import { useAuth } from '../../context/AuthContext';
import { STAGES, dueOf, nextStep, priorityOf, subtaskCount, tickedAt } from './taskMeta';
import { tr } from '../../utils/language';

/** One task: what it is, where it stands and its steps. A side panel on desktop, a bottom sheet on phones. */
export default function TaskPanel({ task: current, company, decides, canDelete, isMine, onEdit, onStuck, onGoOn, onPhoto, onClose, onGoal, onMove, onAddSubtask, onToggleSubtask, onDeleteSubtask, onDelete }) {
  const has = useFeatures();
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
  const step = nextStep(task, decides);
  const mustTick = Boolean(task.permissions?.requires_steps) && total > 0;
  const locked = mustTick && !decides && ['REVIEW', 'COMPLETED'].includes(task.status); // sent: the steps are part of the proof
  const canLink = decides || Boolean(task.permissions?.can_edit_task); // as for editing the task (the server decides)
  // Only someone who may approve this work can put it in Done.
  const stages = STAGES.filter((s) => decides || s.id !== 'COMPLETED' || task.status === 'COMPLETED');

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
    <Modal
      isOpen
      onClose={onClose}
      title={task.projects?.name || tr('Task')}
      variant="sheet"
      footer={(canDelete || step) && (
        <>
          {canDelete && (
            <button type="button" onClick={() => onDelete(task)} className="ws-btn-secondary !text-fg-3 hover:!text-bad sm:mr-auto">
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
          {step && <button type="button" onClick={() => onMove(task.id, step.status)} className="ws-btn-primary">{step.label}</button>}
        </>
      )}
    >
      <div className="space-y-6">
        <div>
          <div className="flex items-start justify-between gap-4">
            <h3 className="min-w-0 break-words font-display text-2xl font-medium leading-[1.12] tracking-[-0.02em] text-fg">{task.title}</h3>
            {decides && task.status !== 'COMPLETED' && (
              <button type="button" onClick={onEdit} className="ws-btn-secondary shrink-0"><WriteIcon className="h-4 w-4" /> Edit</button>
            )}
          </div>
          {task.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg-2">{task.description}</p>}
          {task.goal && has('GOALS') && (
            <Link to={`/okrs/${task.goal.id}`} className="mt-3 block text-sm text-fg-3 hover:text-fg">{tr('Helps the goal')} <span className="font-medium text-fg-2">{task.goal.title}</span></Link>
          )}
        </div>

        {task.stuck_reason ? (
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 break-words text-sm text-warn">{tr('Stuck: {why}', { why: stuckText(task) })}</p>
            {isMine && <button type="button" onClick={() => onGoOn(task)} className="ws-btn-secondary shrink-0">{tr('I can continue')}</button>}
          </div>
        ) : isMine && ['TODO', 'IN_PROGRESS'].includes(task.status) && (
          <button type="button" onClick={() => onStuck(task)} className="ws-btn-secondary">{tr("I'm stuck")}</button>
        )}

        <dl className="divide-y divide-line border-y border-line text-sm">
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3"><label htmlFor="task-status">{tr('Stage')}</label></dt>
            <dd>
              <select id="task-status" value={task.status} onChange={(e) => onMove(task.id, e.target.value)} className="cursor-pointer rounded-lg bg-surface-2 px-3 py-1.5 text-sm text-fg">
                {stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </dd>
          </div>
          {task.customer && (
            <div className="flex min-h-12 items-center justify-between gap-4">
              <dt className="shrink-0 text-fg-3">{tr('Customer')}</dt>
              <dd className="min-w-0 break-words text-right text-fg">{task.customer}</dd>
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">{tr('Assigned to')}</dt>
            <dd className="flex items-center gap-2 text-fg"><Avatar name={task.assignee?.name || 'Unassigned'} src={task.assignee?.avatar_url} size="xs" />{task.assignee?.name || 'Unassigned'}</dd>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">{tr('Due')}</dt>
            <dd className={due?.late ? 'text-bad' : 'text-fg'}>{due ? due.text.replace(/^Due /, '').replace(/^t/, 'T') : tr('No date')}</dd>
          </div>
          {task.repeat && (
            <div className="flex min-h-12 items-center justify-between gap-4">
              <dt className="text-fg-3">{tr('Repeats')}</dt>
              <dd className="text-right text-fg">{task.repeat.paused ? tr('Paused') : repeatText(task.repeat)}</dd>
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-4">
            <dt className="text-fg-3">{tr('Priority')}</dt>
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
          <p className="text-sm text-fg-3">{tr('This task needs a photo of the finished work before it can be approved.')}</p>
        )}

        {(task.photos?.length > 0 || (isMine && task.permissions?.requires_proof_of_work && ['TODO', 'IN_PROGRESS'].includes(task.status))) && (
          <section aria-labelledby="task-photos">
            <h4 id="task-photos" className="mb-2 text-sm font-medium text-fg">{tr('Photos')}</h4>
            {task.photos?.length > 0 && <WorkPhotos key={task.photos.length} companyId={company.id} taskId={task.id} />}
            {isMine && ['TODO', 'IN_PROGRESS'].includes(task.status) && <button type="button" onClick={() => onPhoto(task)} className="ws-btn-secondary mt-3">{tr('Add a photo')}</button>}
          </section>
        )}

        {decides && task.status === 'COMPLETED' && <TaskReceipt key={task.id} company={company} task={task} />}

        <section aria-labelledby="task-steps">
          <h4 id="task-steps" className="text-sm font-medium text-fg">{tr('Steps')} {total > 0 && <span className="font-normal text-fg-3">{tr('{done} of {total}', { done, total })}</span>}</h4>
          {mustTick && !['REVIEW', 'COMPLETED'].includes(task.status) && <p className="mt-0.5 text-xs text-fg-3">{tr('All of them must be ticked before the work is sent.')}</p>}
          <ul className="mt-2">
            {(task.subtasks || []).map((subtask) => (
              <li key={subtask.id} className="group flex min-h-11 items-center gap-3 border-b border-line">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 text-sm">
                  <input type="checkbox" checked={subtask.status === 'COMPLETED'} disabled={locked} onChange={() => onToggleSubtask(subtask.id, subtask.status)} className="h-[18px] w-[18px] shrink-0 accent-accent" />
                  <span className={subtask.status === 'COMPLETED' ? 'text-fg-3 line-through' : 'text-fg'}>{subtask.title}</span>
                </label>
                {subtask.status === 'COMPLETED' && <span className="shrink-0 font-mono text-xs text-fg-3">{tickedAt(subtask)}</span>}
                {(decides || subtask.created_by === user?.id) && !locked && <button type="button" onClick={() => onDeleteSubtask(subtask.id)} className="rounded-md p-2 text-fg-3 hover:text-bad focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100" aria-label={`Delete ${subtask.title}`}>
                  <X className="h-4 w-4" />
                </button>}
              </li>
            ))}
          </ul>
          {!locked && <form onSubmit={add} className="flex min-h-11 items-center gap-3">
            <Plus className="h-[18px] w-[18px] shrink-0 text-fg-3" aria-hidden="true" />
            <input ref={inputRef} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={tr('Add a step')} aria-label={tr('Add a step')} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-fg outline-none placeholder:text-fg-3 focus-visible:!outline-none" />
            {title.trim() && <button type="submit" disabled={adding} className="text-sm font-medium text-accent-text">{tr('Add')}</button>}
          </form>}
        </section>
      </div>
    </Modal>
  );
}
