import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useStuck from '../../hooks/useStuck';
import { stuckText } from '../../utils/stuck';
import DayStrand from '../home/DayStrand';
import EmptyState from '../EmptyState';
import { dueOf, stepsLeftText, stepsToTick, subtaskCount } from '../tasks/taskMeta';
import StuckSheet from '../tasks/StuckSheet';
import SendWork from '../photos/SendWork';
import { CameraIcon } from '../Icons';
import { LanguageOffer } from './LanguageRow';
import { Day, KeyResults, Section } from './PhoneHome';
import { tr } from '../../utils/language';

const BIG = 'min-h-[54px] w-full !text-base';
const toneOf = (due) => (due?.late ? 'text-bad' : due?.today ? 'text-warn' : 'text-fg-3');

/** The steps that must all be ticked, big enough for a thumb. */
function Steps({ steps, onTick }) {
  return (
    <ul aria-label={tr('Steps')} className="mt-4 divide-y divide-line border-y border-line">
      {steps.map((step) => {
        const done = step.status === 'COMPLETED';
        return (
          <li key={step.id}>
            <label className="flex min-h-[54px] cursor-pointer items-center gap-4 py-2.5 active:opacity-60">
              <input type="checkbox" checked={done} onChange={() => onTick(step)} className="h-6 w-6 shrink-0 accent-accent" />
              <span className={`min-w-0 break-words text-base leading-snug ${done ? 'text-fg-3 line-through' : 'text-fg'}`}>{step.title}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** The one task to do now, with everything needed to finish it. */
function NowTask({ task: saved, companyId, busy, onDone, onPhoto, onStuck, onChanged }) {
  const [ticks, setTicks] = useState({}); // shown at once, before the server has answered
  const task = { ...saved, subtasks: (saved.subtasks || []).map((s) => ({ ...s, status: ticks[s.id] ?? s.status })) };
  const left = stepsToTick(task);
  const tick = async (step) => {
    const status = step.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    setTicks((all) => ({ ...all, [step.id]: status }));
    navigator.vibrate?.(8);
    try {
      await API.patch(`/companies/${companyId}/tasks/subtasks/${step.id}`, { status });
      onChanged();
    } catch (err) {
      setTicks((all) => ({ ...all, [step.id]: step.status }));
      toast.error(err.response?.data?.message || tr('No connection. That step was not saved.'));
    }
  };
  const due = dueOf(task);
  const steps = subtaskCount(task);
  const mayFinish = task.permissions?.can_mark_complete !== false;
  const needsPhoto = task.permissions?.requires_proof_of_work && task.verification_status !== 'APPROVED';
  return (
    <div className="px-4 pt-4 sm:px-5">
      <h3 className="break-words text-xl font-medium leading-snug text-fg">{task.title}</h3>
      {task.description && <p className="mt-1.5 line-clamp-3 whitespace-pre-line break-words text-sm text-fg-2">{task.description}</p>}
      {task.customer && <p className="mt-2 break-words text-sm text-fg-2">{tr('For {name}', { name: task.customer })}</p>}
      <p className={`mt-2 text-sm ${toneOf(due)}`}>{due?.text || tr('No date')}</p>
      {task.verification_status === 'REJECTED' && (
        <p className="mt-1 text-sm text-bad">{tr('Your manager sent this back.')} <Link to="/notifications" className="underline underline-offset-4">{tr('Read why')}</Link></p>
      )}
      {task.permissions?.requires_steps && steps.total > 0 && <Steps steps={task.subtasks} onTick={tick} />}
      <Link to="/tasks" state={{ openTask: task.id }} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 active:opacity-60">
        {steps.total > 0 ? tr('{done} of {total} steps done', steps) : tr('Open the task')}<ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
      <div className="mt-1 space-y-3">
        {!mayFinish ? <p className="text-sm text-fg-3">{tr('Your manager marks this one done.')}</p> : needsPhoto ? (
          <button type="button" disabled={left > 0} onClick={() => onPhoto(task)} className={`ws-btn-primary ${BIG}`}><CameraIcon className="h-[22px] w-[22px]" /> {tr('Done, take photo')}</button>
        ) : (
          <button type="button" disabled={busy || left > 0} onClick={() => onDone(task)} className={`ws-btn-primary ${BIG}`}>{tr('Done')}</button>
        )}
        {mayFinish && left > 0 && <p className="text-center text-sm text-fg-3">{stepsLeftText(left)}</p>}
        <div className="flex gap-3">
          {needsPhoto && mayFinish && !task.photos?.length && <button type="button" onClick={() => onPhoto(task, true)} className={`ws-btn-secondary !px-2 ${BIG}`}>{tr('Photo before')}</button>}
          <button type="button" onClick={() => onStuck(task)} className={`ws-btn-secondary !px-2 ${BIG}`}>{tr("I'm stuck")}</button>
        </div>
      </div>
    </div>
  );
}

function TaskRows({ tasks, onPick }) {
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => {
        const due = dueOf(task);
        return (
          <li key={task.id}>
            <button type="button" onClick={() => onPick(task)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-surface-2 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{task.title}</span>
                <span className={`block text-xs ${due?.late ? 'text-bad' : 'text-fg-3'}`}>{due?.text || tr('No date')}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Home on a phone for people who only do the work (docs/staff-screen.md): one task with its buttons, then the rest of
 * today. `items` is the ordered list of homeData.js. Work without a hurry, projects and goals are a tap away.
 */
export default function StaffHome({ title, note, strand, companyId, items, inReview, tasksFailed, day, suggest, onChanged, onCheckin }) {
  const [picked, setPicked] = useState(null);
  const [sending, setSending] = useState(null); // { task, before }
  const [stuckTask, setStuckTask] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const { busy, setStuck, goOn } = useStuck(companyId, onChanged);

  const open = items.filter((i) => i.task);
  const free = open.filter((i) => !i.task.stuck_reason);
  const stuck = open.filter((i) => i.task.stuck_reason).map((i) => i.task);
  const now = (free.find((i) => i.task.id === picked) || free[0])?.task;
  const rest = free.filter((i) => i.task !== now);
  const today = rest.filter((i) => i.urgent).map((i) => i.task);
  const later = rest.length - today.length;
  const nowIsDue = free.some((i) => i.task === now && i.urgent);
  const checkins = items.filter((i) => i.keyResult).map((i) => ({ keyResult: i.keyResult, note: i.meta }));

  const setStatus = (task, status) => API.patch(`/companies/${companyId}/tasks/${task.id}/status`, { status });
  const undo = async (task) => {
    try {
      await setStatus(task, task.status);
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || tr('Could not undo that.'));
    }
  };
  const finish = async (task) => {
    setFinishing(true);
    try {
      await setStatus(task, 'COMPLETED'); // the server sends it to the manager first
      navigator.vibrate?.(12);
      toast.success((t) => (
        <span className="flex items-center gap-3">
          {tr('Sent to your manager to check')}
          <button type="button" onClick={() => { toast.dismiss(t.id); undo(task); }} className="-my-2 -mr-2 px-2 py-2 font-semibold text-accent-text">{tr('Undo')}</button>
        </span>
      ), { duration: 6000 });
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || tr('Could not send this. Please try again.'));
    } finally {
      setFinishing(false);
    }
  };
  const pick = (task) => {
    setPicked(task.id);
    document.getElementById('now')?.scrollIntoView({ block: 'center' });
  };

  return (
    <div className="space-y-8 px-4 py-4 sm:px-6">
      <header>
        <LanguageOffer />
        <h1 className="font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg">{title}</h1>
        {!tasksFailed && (
          <>
            <p className="mt-1 text-sm text-fg-3">{note}</p>
            <DayStrand {...strand} className="mb-3 mt-2" />
          </>
        )}
        <Day {...day} />
      </header>

      {tasksFailed ? <p role="alert" className="text-sm text-fg-3">{tr('Your tasks did not load.')}</p> : (
        <>
          {now ? (
            <Section id="now" title={now.id === picked ? tr('Your task') : nowIsDue ? tr('Do this first') : tr('Next')}>
              <NowTask key={now.id} task={now} companyId={companyId} onChanged={onChanged} busy={finishing} onDone={finish} onPhoto={(task, before = false) => setSending({ task, before })} onStuck={setStuckTask} />
            </Section>
          ) : !stuck.length && <EmptyState scene="rest" title={tr('You have no open tasks')} description={tr('New ones appear here.')} />}

          {today.length > 0 && <Section id="after" title={nowIsDue && now.id !== picked ? tr('After that') : tr('Also today')}><TaskRows tasks={today} onPick={pick} /></Section>}

          {stuck.length > 0 && (
            <Section id="my-stuck" title={tr('Waiting for help')}>
              <ul className="divide-y divide-line">
                {stuck.map((task) => (
                  <li key={task.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <Link to="/tasks" state={{ openTask: task.id }} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{task.title}</span>
                      <span className="block truncate text-xs text-warn">{stuckText(task)}</span>
                    </Link>
                    <button type="button" disabled={busy} onClick={() => goOn(task)} className="ws-btn-secondary shrink-0">{tr('I can continue')}</button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {(later > 0 || inReview > 0) && (
            <Link to="/tasks" className="flex min-h-11 items-center justify-between gap-3 text-sm text-fg-2 active:opacity-60">
              {[later > 0 && tr('{n} for later', { n: later }), inReview > 0 && tr('{n} with your manager', { n: inReview })].filter(Boolean).join(', ')}
              <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
            </Link>
          )}
        </>
      )}

      {suggest}
      {checkins.length > 0 && <KeyResults list={checkins} onCheckin={onCheckin} />}

      {stuckTask && <StuckSheet task={stuckTask} busy={busy} onSend={setStuck} onClose={() => setStuckTask(null)} />}
      {sending && (
        <SendWork task={sending.task} before={sending.before} companyId={companyId} onClose={() => setSending(null)} onSuccess={onChanged} />
      )}
    </div>
  );
}
