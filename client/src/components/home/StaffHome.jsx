import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useStuck from '../../hooks/useStuck';
import { offerUndo } from '../../utils/undo';
import { stuckText } from '../../utils/stuck';
import EmptyState from '../EmptyState';
import { FillIn } from '../work/TaskExtras';
import { useAuth } from '../../context/AuthContext';
import { detailsLeft, detailsLeftText } from '../../utils/work';
import { dueOf, stepsLeftText, stepsToTick, subtaskCount } from '../tasks/taskMeta';
import SentBack from '../tasks/SentBack';
import StuckSheet from '../tasks/StuckSheet';
import SendWork from '../photos/SendWork';
import { CameraIcon } from '../Icons';
import { Day, HomeFrame, KeyResults, Section, Standing } from './HomeScreen';
import TodayTargets from './TodayTargets';
import { useIsPhone } from '../../hooks/useIsPhone';

const BIG = 'min-h-[54px] w-full !text-base lg:min-h-11 lg:w-auto lg:!px-6 lg:!text-sm'; // made for a thumb
const toneOf = (due) => (due?.late ? 'text-bad' : due?.text === 'Due today' ? 'text-warn' : 'text-fg-3');

/** The steps that must all be ticked, big enough for a thumb. */
function Steps({ steps, onTick }) {
  return (
    <ul aria-label="Steps" className="mt-4 divide-y divide-line border-y border-line">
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
  const { activeCompany } = useAuth();
  const missing = detailsLeft(activeCompany, task);
  const [filling, setFilling] = useState(false);
  const tick = async (step) => {
    const status = step.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    setTicks((all) => ({ ...all, [step.id]: status }));
    navigator.vibrate?.(8);
    try {
      await API.patch(`/companies/${companyId}/tasks/subtasks/${step.id}`, { status });
      onChanged();
    } catch (err) {
      setTicks((all) => ({ ...all, [step.id]: step.status }));
      toast.error(err.response?.data?.message || 'No connection. That step was not saved.');
    }
  };
  const due = dueOf(task);
  const steps = subtaskCount(task);
  const mayFinish = task.permissions?.can_mark_complete !== false;
  const needsPhoto = task.permissions?.requires_proof_of_work && task.verification_status !== 'APPROVED';
  return (
    <div className="px-4 pt-4 sm:px-5">
      <h3 className="break-words text-2xl font-medium leading-snug text-fg">{task.title}</h3>
      {task.description && <p className="mt-1.5 line-clamp-3 whitespace-pre-line break-words text-sm text-fg-2">{task.description}</p>}
      {task.customer && <p className="mt-2 break-words text-sm text-fg-2">For {task.customer}</p>}
      <p className={`mt-2 text-sm ${toneOf(due)}`}>{due?.text || 'No date'}</p>
      <SentBack task={task} className="mt-3" />
      {task.permissions?.requires_steps && steps.total > 0 && <Steps steps={task.subtasks} onTick={tick} />}
      <Link to="/tasks" state={{ openTask: task.id }} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 active:opacity-60">
        {steps.total > 0 ? `${steps.done} of ${steps.total} steps done` : 'Open the task'}<ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
      <div className="mt-1 space-y-3 lg:mt-2 lg:flex lg:flex-wrap lg:items-center lg:gap-3 lg:space-y-0">
        {!mayFinish ? <p className="text-sm text-fg-3">Your manager marks this one done.</p> : missing.length > 0 ? (
          <button type="button" onClick={() => setFilling(true)} className={`ws-btn-primary ${BIG}`}>Fill in the details</button>
        ) : needsPhoto ? (
          <button type="button" disabled={left > 0} onClick={() => onPhoto(task)} className={`ws-btn-primary ${BIG}`}><CameraIcon className="h-[22px] w-[22px]" /> Done, take photo</button>
        ) : (
          <button type="button" disabled={busy || left > 0} onClick={() => onDone(task)} className={`ws-btn-primary ${BIG}`}>Done</button>
        )}
        {mayFinish && (missing.length > 0 || left > 0) && <p className="text-center text-sm text-fg-3">{missing.length ? detailsLeftText(missing) : stepsLeftText(left)}</p>}
        <div className="flex gap-3">
          {needsPhoto && mayFinish && !task.photos?.length && <button type="button" onClick={() => onPhoto(task, true)} className={`ws-btn-secondary !px-2 ${BIG}`}>Photo before</button>}
          <button type="button" onClick={() => onStuck(task)} className={`ws-btn-secondary !px-2 ${BIG}`}>I&apos;m stuck</button>
        </div>
      </div>
      {filling && <FillIn task={saved} what="details" onClose={() => setFilling(false)} onSaved={onChanged} />}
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
            <button type="button" onClick={() => onPick(task)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-surface-2 lg:hover:bg-surface-2 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{task.title}</span>
                <span className={`block text-xs ${due?.late ? 'text-bad' : 'text-fg-3'}`}>{due?.text || 'No date'}</span>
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
 * Home for people who only do the work (docs/staff-screen.md): one task with its buttons, then the rest of
 * today. `items` is the ordered list of homeData.js. Work without a hurry, projects and goals are a tap away; on a computer they stand beside it.
 */
export default function StaffHome({ title, note, companyId, items, targets, numbers, inReview, tasksFailed, day, suggest, onChanged, onCheckin, projects }) {
  const isPhone = useIsPhone();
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
  const dueToday = rest.filter((i) => i.urgent).map((i) => i.task);
  const later = rest.length - dueToday.length;
  const nowIsDue = free.some((i) => i.task === now && i.urgent);
  const today = <Day {...day} />;
  const results = numbers.length > 0 && <KeyResults list={numbers} onCheckin={onCheckin} />;

  const setStatus = (task, status) => API.patch(`/companies/${companyId}/tasks/${task.id}/status`, { status });
  const undo = async (task) => {
    try {
      await setStatus(task, task.status);
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not undo that.');
    }
  };
  const finish = async (task) => {
    setFinishing(true);
    try {
      await setStatus(task, 'COMPLETED'); // the server sends it to the manager first
      navigator.vibrate?.(12);
      offerUndo('Sent to your manager to check', () => undo(task));
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send this. Please try again.');
    } finally {
      setFinishing(false);
    }
  };
  const pick = (task) => {
    setPicked(task.id);
    document.getElementById('now')?.scrollIntoView({ block: 'center' });
  };

  return (
    <HomeFrame
      title={title} note={!tasksFailed && note}
      side={!isPhone && <>{today}{suggest}{results}<Standing projects={projects} /></>}
    >
      {isPhone && today}
      <TodayTargets targets={targets} onAdd={onCheckin} />
      {tasksFailed ? <p role="alert" className="text-sm text-fg-3">Your tasks did not load.</p> : (
        <>
          {now ? (
            <Section id="now" title={now.id === picked ? 'Your task' : nowIsDue ? 'Do this first' : 'Next'}>
              <NowTask key={now.id} task={now} companyId={companyId} onChanged={onChanged} busy={finishing} onDone={finish} onPhoto={(task, before = false) => setSending({ task, before })} onStuck={setStuckTask} />
            </Section>
          ) : !stuck.length && <EmptyState scene="rest" title="You have no open tasks" description="New ones appear here." />}

          {dueToday.length > 0 && <Section id="after" title={nowIsDue && now.id !== picked ? 'After that' : 'Also today'}><TaskRows tasks={dueToday} onPick={pick} /></Section>}

          {stuck.length > 0 && (
            <Section id="my-stuck" title="Waiting for help">
              <ul className="divide-y divide-line">
                {stuck.map((task) => (
                  <li key={task.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <Link to="/tasks" state={{ openTask: task.id }} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{task.title}</span>
                      <span className="block truncate text-xs text-warn">{stuckText(task)}</span>
                    </Link>
                    <button type="button" disabled={busy} onClick={() => goOn(task)} className="ws-btn-secondary shrink-0">I can continue</button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {(later > 0 || inReview > 0) && (
            <Link to="/tasks" className="ws-section flex min-h-14 items-center justify-between gap-3 px-4 text-base font-medium text-fg active:opacity-60 sm:px-5">
              {[later > 0 && `${later} for later`, inReview > 0 && `${inReview} with your manager`].filter(Boolean).join(', ')}
              <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
            </Link>
          )}
        </>
      )}

      {isPhone && suggest}
      {isPhone && results}

      {stuckTask && <StuckSheet task={stuckTask} busy={busy} onSend={setStuck} onClose={() => setStuckTask(null)} />}
      {sending && (
        <SendWork task={sending.task} before={sending.before} companyId={companyId} onClose={() => setSending(null)} onSuccess={onChanged} />
      )}
    </HomeFrame>
  );
}
