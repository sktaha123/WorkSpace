import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { okrApi, errorMessage } from '../services/okrApi';
import { formatDate, needsUpdate, checkinAgeLabel, pickDefaultCycle } from '../utils/okr';
import { cycleTiming } from '../utils/cycle';
import PageHeader from '../components/PageHeader';
import WorkLoop from '../components/WorkLoop';
import PaceBoard from '../components/okr/PaceBoard';
import Avatar from '../components/ui/Avatar';
import SetupSteps from '../components/SetupSteps';
import CheckinModal from '../components/okr/CheckinModal';
import { CardSkeleton } from '../components/SkeletonLoader';
import { GoalsIcon, LeaveIcon, ReviewIcon, TasksIcon } from '../components/Icons';

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const DO_NEXT_LIMIT = 8;

const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const timeOf = (value) => (value ? new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Everything Home shows, from the same endpoints the other screens use. A failed part is null, not empty. */
async function loadHome(companyId, canReview) {
  const part = (promise) => promise.catch((err) => { console.error('Home:', err); return null; });
  const [tasks, mine, verifications, leaves, attendance, company, cycles] = await Promise.all([
    part(API.get(`/companies/${companyId}/tasks`).then((r) => r.data.tasks || [])),
    part(okrApi.getMine(companyId).then((r) => r.keyResults || [])),
    canReview ? part(API.get(`/companies/${companyId}/tasks/verifications/pending`).then((r) => r.data.verifications || [])) : [],
    part(API.get(`/companies/${companyId}/attendance/leaves`).then((r) => r.data.leaves || [])),
    part(API.get(`/companies/${companyId}/attendance`).then((r) => r.data.attendances || [])),
    part(API.get(`/companies/${companyId}`).then((r) => r.data.company?.company_members || [])),
    part(okrApi.listCycles(companyId).then((r) => r.cycles || [])),
  ]);

  const cycleId = pickDefaultCycle(cycles);
  const objectives = cycles === null ? null
    : cycleId ? await part(okrApi.listObjectives(companyId, { cycle: cycleId }).then((r) => r.objectives || []))
      : [];

  const cycle = (cycles || []).find((c) => c.id === cycleId) || null;
  return { tasks, keyResults: mine, verifications, leaves, attendance, members: company, objectives, cycle };
}

/** What this person should do, most urgent first. */
function doNext(data, userId, canReview, today) {
  const items = [];
  const myTasks = (data.tasks || []).filter((t) => t.assigned_to === userId && t.status !== 'COMPLETED' && t.status !== 'REVIEW');

  myTasks.forEach((task) => {
    const due = task.deadline ? String(task.deadline).slice(0, 10) : null;
    const overdue = due && due < today;
    const rank = overdue ? 0 : due === today ? 1 : 4;
    items.push({
      key: `task-${task.id}`, rank, urgent: rank < 4, icon: TasksIcon, to: '/tasks',
      sort: `${due || '9999'}-${PRIORITY_RANK[String(task.priority).toUpperCase()] ?? 2}`,
      title: task.title,
      meta: [task.projects?.name, overdue ? `Overdue since ${formatDate(due)}` : due === today ? 'Due today' : due ? `Due ${formatDate(due)}` : 'No due date'].filter(Boolean).join(' · '),
      tag: overdue ? { text: 'Overdue', className: 'ws-badge-red' } : null,
    });
  });

  (data.keyResults || [])
    .filter((kr) => needsUpdate(kr, { objectiveStatus: kr.objective?.status, cycleStatus: 'ACTIVE' }))
    .forEach((kr) => items.push({
      key: `kr-${kr.id}`, rank: 2, urgent: true, icon: GoalsIcon, keyResult: kr, sort: kr.title,
      title: `Update "${kr.title}"`,
      meta: `${kr.objective?.title} · ${checkinAgeLabel(kr)}`,
      tag: null,
    }));

  if (canReview && data.verifications?.length) {
    items.push({
      key: 'reviews', rank: 3, urgent: true, icon: ReviewIcon, to: '/verifications', sort: '',
      title: `Review ${plural(data.verifications.length, 'task', 'tasks')}`,
      meta: data.verifications.slice(0, 2).map((t) => t.title).join(', '),
      tag: null,
    });
  }

  const pendingLeaves = canReview ? (data.leaves || []).filter((l) => l.status === 'PENDING' && l.user_id !== userId) : [];
  if (pendingLeaves.length) {
    items.push({
      key: 'leaves', rank: 3, urgent: true, icon: LeaveIcon, to: '/leaves', sort: '',
      title: `Decide ${plural(pendingLeaves.length, 'leave request', 'leave requests')}`,
      meta: pendingLeaves.slice(0, 3).map((l) => l.profiles?.name).filter(Boolean).join(', '),
      tag: null,
    });
  }

  return items.sort((a, b) => a.rank - b.rank || a.sort.localeCompare(b.sort));
}

function DoNextRow({ item, onCheckin }) {
  const body = (
    <>
      <item.icon className="h-[18px] w-[18px] shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{item.title}</span>
        <span className="block truncate text-xs text-fg-3">{item.meta}</span>
      </span>
      {item.tag && <span className={`ws-badge ${item.tag.className} shrink-0`}>{item.tag.text}</span>}
    </>
  );
  const className = 'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5';

  if (item.keyResult) {
    return (
      <button type="button" className={className} onClick={() => onCheckin(item.keyResult)}>
        {body}
        <span className="ws-btn-secondary shrink-0 !px-2.5 !py-1 !text-xs">Check in</span>
      </button>
    );
  }
  return <Link to={item.to} className={className}>{body}</Link>;
}

const LoadError = ({ what }) => <p className="px-5 py-4 text-sm text-fg-3" role="alert">{what} did not load.</p>;

export default function Home() {
  const { user, activeCompany } = useAuth();
  const { canManage, isOwner, isAdmin } = usePermissions();
  const companyId = activeCompany?.id;

  const [data, setData] = useState(null);
  const [checkinFor, setCheckinFor] = useState(null);
  const [marking, setMarking] = useState(false);
  const refresh = useCallback(() => loadHome(companyId, canManage).then(setData), [companyId, canManage]);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    loadHome(companyId, canManage).then((result) => { if (!cancelled) setData(result); });
    return () => { cancelled = true; };
  }, [companyId, canManage]);

  if (!data) {
    return (
      <div className="grid gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
        <CardSkeleton /><CardSkeleton />
      </div>
    );
  }

  const now = new Date();
  const today = dayKey(now);
  const utcToday = now.toISOString().slice(0, 10);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(user?.name || user?.username || '').split(' ')[0];

  const items = doNext(data, user?.id, canManage, today);
  const urgent = items.filter((i) => i.urgent).length;
  const companyGoals = (data.objectives || []).filter((o) => o.level === 'COMPANY' && o.status !== 'ARCHIVED');

  const todayLogs = (data.attendance || []).filter((l) => l.date === today || l.date === utcToday);
  const myLog = todayLogs.find((l) => l.user_id === user?.id);
  const members = (data.members || []).filter((m) => !m.status || m.status === 'ACTIVE');
  const onLeave = new Set((data.leaves || [])
    .filter((l) => l.status === 'APPROVED' && l.start_date <= today && today <= l.end_date)
    .map((l) => l.user_id));

  const done = {
    workspace: true,
    people: members.length > 1,
    goal: companyGoals.length > 0,
    task: (data.tasks || []).length > 0,
  };
  const showSetup = (isOwner || isAdmin)
    && data.members !== null && data.objectives !== null && data.tasks !== null
    && !(done.people && done.goal && done.task);

  const myOpen = (data.tasks || []).filter((t) => t.assigned_to === user?.id && t.status !== 'COMPLETED' && t.status !== 'REVIEW');
  const myInReview = (data.tasks || []).filter((t) => t.assigned_to === user?.id && t.status === 'REVIEW');
  const checkinsDue = items.filter((i) => i.keyResult).length;
  const timing = cycleTiming(data.cycle);

  const loop = [
    { title: 'Set goals', text: 'Agree what the company wants this cycle.', count: data.objectives === null ? null : companyGoals.length, unit: companyGoals.length === 1 ? 'company goal' : 'company goals', to: '/okrs' },
    { title: 'Check in', text: 'Record how far each key result has moved.', count: data.keyResults === null ? null : checkinsDue, unit: 'due from you', to: '/okrs', alert: true },
    { title: 'Do the work', text: 'Finish tasks and send proof.', count: data.tasks === null ? null : myOpen.length, unit: myOpen.length === 1 ? 'open task' : 'open tasks', to: '/tasks' },
    canManage
      ? { title: 'Review', text: 'Approve finished work or send it back.', count: data.verifications === null ? null : data.verifications.length, unit: 'waiting for you', to: '/verifications', alert: true }
      : { title: 'Review', text: 'A manager approves finished work.', count: data.tasks === null ? null : myInReview.length, unit: 'with your manager', to: '/tasks' },
  ];

  const markPresent = async () => {
    setMarking(true);
    try {
      await API.post(`/companies/${companyId}/attendance/mark-present`);
      toast.success('Marked as present');
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not mark you present.'));
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title={`${greeting}${firstName ? `, ${firstName}` : ''}`}
        description={urgent ? `${plural(urgent, 'thing needs', 'things need')} you today.` : 'Nothing is urgent today.'}
        actions={<Link to="/okrs" state={{ create: true }} className="ws-btn-secondary"><GoalsIcon className="h-4 w-4" /><span>New goal</span></Link>}
      />

      {showSetup && (
        <section aria-labelledby="setup" className="space-y-3">
          <h2 id="setup" className="text-sm font-semibold text-fg">Finish setting up</h2>
          <SetupSteps
            done={done}
            values={{
              workspace: activeCompany.name,
              people: plural(members.length, 'member', 'members'),
              goal: companyGoals[0]?.title,
              task: data.tasks?.[0]?.title,
            }}
          />
        </section>
      )}

      <WorkLoop steps={loop} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section className="ws-card overflow-hidden" aria-labelledby="do-next">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <h2 id="do-next" className="text-sm font-semibold text-fg">Do next</h2>
              {urgent > 0 && <span className="ws-badge ws-badge-neon">{urgent} today</span>}
            </div>
            {data.tasks === null ? <LoadError what="Your tasks" /> : items.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-fg-3">Nothing is assigned to you right now.</p>
            ) : (
              <ul className="ws-stagger divide-y divide-line">
                {items.slice(0, DO_NEXT_LIMIT).map((item) => (
                  <li key={item.key}><DoNextRow item={item} onCheckin={setCheckinFor} /></li>
                ))}
              </ul>
            )}
            {items.length > DO_NEXT_LIMIT && (
              <Link to="/tasks" className="block border-t border-line px-4 py-2.5 text-xs font-medium text-fg-3 hover:text-fg">
                {items.length - DO_NEXT_LIMIT} more in My work
              </Link>
            )}
          </section>

          <section className="ws-card overflow-hidden" aria-labelledby="goal-pace">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="goal-pace" className="text-sm font-semibold text-fg">
                Where the goals stand
                {data.cycle && <span className="ml-2 font-normal text-fg-3">{data.cycle.name}{timing ? `, ${timing.text.toLowerCase()}` : ''}</span>}
              </h2>
              <Link to="/okrs" className="text-xs font-medium text-fg-3 hover:text-fg">Open Goals</Link>
            </div>
            {data.objectives === null ? <LoadError what="Goals" /> : companyGoals.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-fg-3">No company goal in this cycle yet. A company goal says what everyone is working towards.</p>
            ) : (
              <PaceBoard cycle={data.cycle} goals={companyGoals} />
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="ws-card p-4" aria-labelledby="your-day">
            <h2 id="your-day" className="text-sm font-semibold text-fg">Your day</h2>
            {data.attendance === null ? <p className="mt-3 text-sm text-fg-3" role="alert">Attendance did not load.</p> : myLog ? (
              <p className="animate-pop-in mt-3 flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-medium text-ok">
                <Check className="h-4 w-4" /> Present{myLog.clock_in ? ` since ${timeOf(myLog.clock_in)}` : ''}
              </p>
            ) : (
              <button type="button" className="ws-btn-primary mt-3 w-full justify-center" onClick={markPresent} disabled={marking}>
                {marking ? 'Saving…' : 'Mark present'}
              </button>
            )}
            <Link to="/leaves" className="mt-3 block text-xs font-medium text-fg-3 hover:text-fg">Request leave</Link>
          </section>

          {canManage && data.members !== null && data.attendance !== null && (
            <section className="ws-card p-4" aria-labelledby="team-today">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="team-today" className="text-sm font-semibold text-fg">Team today</h2>
                <span className="text-xs text-fg-3">{members.filter((m) => todayLogs.some((l) => l.user_id === m.user_id)).length} of {members.length} in</span>
              </div>
              <ul className="space-y-2.5">
                {members.slice(0, 6).map((member) => {
                  const log = todayLogs.find((l) => l.user_id === member.user_id);
                  const name = member.profiles?.name || member.profiles?.username || 'Member';
                  return (
                    <li key={member.user_id} className="flex items-center gap-2.5">
                      <Avatar name={name} src={member.profiles?.avatar_url} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm text-fg-2">{name}</span>
                      <span className={`ws-badge shrink-0 ${log ? 'ws-badge-green' : onLeave.has(member.user_id) ? 'ws-badge-amber' : 'ws-badge-gray'}`}>
                        {log ? `In ${timeOf(log.clock_in)}`.trim() : onLeave.has(member.user_id) ? 'On leave' : 'Not marked'}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {members.length > 6 && <Link to="/attendance" className="mt-3 block text-xs font-medium text-fg-3 hover:text-fg">See all {members.length}</Link>}
            </section>
          )}
        </div>
      </div>

      <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={refresh} />
    </div>
  );
}
