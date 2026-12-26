import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { workToday } from '../utils/days';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import { useIsPhone } from '../hooks/useIsPhone';
import { cycleTiming } from '../utils/cycle';
import PageHeader from '../components/PageHeader';
import WorkLoop from '../components/WorkLoop';
import PaceBoard from '../components/okr/PaceBoard';
import Avatar from '../components/ui/Avatar';
import SetupSteps from '../components/SetupSteps';
import JoinRequests from '../components/people/JoinRequests';
import CheckinModal from '../components/okr/CheckinModal';
import { RouteSkeleton } from '../components/SkeletonLoader';
import { GoalsIcon, ReportsIcon, TasksIcon } from '../components/Icons';
import PhoneHome from '../components/phone/PhoneHome';
import DayStrand from '../components/home/DayStrand';
import DoNext from '../components/home/DoNext';
import CustomerAnswers from '../components/home/CustomerAnswers';
import StuckList from '../components/home/StuckList';
import { SuggestionList } from '../components/home/Suggestions';
import YourDay from '../components/home/YourDay';
import { dayKey, dayNote, doNext, doneToday, closedDays, loadHome, openHome, myProjects, plural, stuckTasks, timeOf, mergeHome, HOME_AREAS } from '../components/home/homeData';
import EmployeeHome from './EmployeeHome';

const EVENING = 17; // from this hour Home offers the day at a glance

const LoadError = ({ what }) => <p className="px-5 py-4 text-sm text-fg-3" role="alert">{what} did not load.</p>;

/** Employees and the people who run things need different screens, so Home is two screens. */
export default function Home() {
  const { canManage } = usePermissions();
  return canManage ? <ManagerHome /> : <EmployeeHome />;
}

function ManagerHome() {
  const { user, activeCompany } = useAuth();
  const { canManage, isOwner, isAdmin, canInviteMembers } = usePermissions();
  const has = useFeatures();
  const goals = has('GOALS');
  const companyId = activeCompany?.id;
  const isPhone = useIsPhone();

  const [data, setData] = useState(null);
  const [checkinFor, setCheckinFor] = useState(null);
  const refresh = useCallback(() => loadHome(companyId, canManage, goals).then((next) => setData(mergeHome(next))), [companyId, canManage, goals]);

  useEffect(() => {
    let cancelled = false;
    openHome((next) => { if (!cancelled) setData(mergeHome(next)); }, companyId, canManage, goals);
    return () => { cancelled = true; };
  }, [companyId, canManage, goals]);
  useLive(refresh, HOME_AREAS);

  if (!data) {
    return (
      <RouteSkeleton />
    );
  }

  const now = new Date();
  const today = dayKey(now);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(user?.name || user?.username || '').split(' ')[0];

  const items = doNext(data, user?.id, canManage, today);
  const stuck = stuckTasks(data, user?.id);
  const urgent = items.filter((i) => i.urgent).length + stuck.length + (data.customers?.wrong.length || 0);
  const companyGoals = (data.objectives || []).filter((o) => o.level === 'COMPANY' && o.status !== 'ARCHIVED');

  const todayLogs = (data.attendance || []).filter((l) => l.date === workToday());
  const myLog = todayLogs.find((l) => l.user_id === user?.id);
  const closed = closedDays(data.holidays, today);
  const members = (data.members || []).filter((m) => !m.status || m.status === 'ACTIVE');
  const onLeave = new Set((data.leaves || [])
    .filter((l) => l.status === 'APPROVED' && l.start_date <= today && today <= l.end_date)
    .map((l) => l.user_id));

  const done = {
    workspace: true,
    people: members.length > 1,
    goal: !goals || companyGoals.length > 0,
    task: (data.tasks || []).length > 0 || data.tasks?.older > 0,
  };
  const showSetup = (isOwner || isAdmin)
    && data.members !== null && data.objectives !== null && data.tasks !== null
    && !(done.people && done.goal && done.task);

  const myOpen = (data.tasks || []).filter((t) => t.assigned_to === user?.id && t.status !== 'COMPLETED' && t.status !== 'REVIEW');
  const myInReview = (data.tasks || []).filter((t) => t.assigned_to === user?.id && t.status === 'REVIEW');
  const checkinsDue = items.filter((i) => i.keyResult).length;
  const timing = cycleTiming(data.cycle);

  const teamOpen = (data.tasks || []).filter((t) => t.status === 'TODO' || t.status === 'IN_PROGRESS').length;
  const teamDone = (data.tasks || []).filter((t) => t.status === 'COMPLETED' && dayKey(new Date(t.reviewed_at || t.updated_at)) === today).length;
  const planning = [
    { title: 'Set goals', text: 'Agree what the company wants this cycle.', count: data.objectives === null ? null : companyGoals.length, unit: companyGoals.length === 1 ? 'company goal' : 'company goals', to: '/okrs' },
    { title: 'Check in', text: 'Record how far each key result has moved.', count: data.keyResults === null ? null : checkinsDue, unit: 'due from you', to: '/okrs', alert: true },
  ];
  // Without goals the work starts with a task and ends with the day.
  const loop = [
    ...(goals ? planning : [{ title: 'Give out work', text: 'One person, one date.', count: data.tasks === null ? null : teamOpen, unit: teamOpen === 1 ? 'open task in the team' : 'open tasks in the team', to: '/tasks' }]),
    { title: 'Do the work', text: 'Finish tasks and send proof.', count: data.tasks === null ? null : myOpen.length, unit: goals ? (myOpen.length === 1 ? 'open task' : 'open tasks') : 'given to you', to: '/tasks' },
    canManage
      ? { title: 'Review', text: 'Approve finished work or send it back.', count: data.verifications === null ? null : data.verifications.length, unit: 'waiting for you', to: '/verifications', alert: true }
      : { title: 'Review', text: 'A manager approves finished work.', count: data.tasks === null ? null : myInReview.length, unit: 'with your manager', to: '/tasks' },
    ...(goals ? [] : [{ title: 'Close the day', text: 'See what got done, and move the rest.', count: data.tasks === null ? null : teamDone, unit: 'finished today', to: '/dashboard/day' }]),
  ];

  const title = `${greeting}${firstName ? `, ${firstName}` : ''}`;
  const finished = doneToday(data.tasks, user?.id, today);
  const strand = { done: finished, total: finished + urgent };
  const note = dayNote(finished, urgent);
  const joinRequests = canInviteMembers && <JoinRequests companyId={companyId} onJoined={refresh} />;
  const setup = showSetup && (
    <section aria-labelledby="setup" className="space-y-3">
      <h2 id="setup" className="text-sm font-semibold text-fg">Finish setting up</h2>
      <SetupSteps
        done={done}
        values={{
          workspace: activeCompany.name,
          people: plural(members.length, 'member', 'members'),
          task: data.tasks?.[0]?.title,
          goal: companyGoals[0]?.title,
        }}
      />
    </section>
  );
  const stuckList = <><CustomerAnswers companyId={companyId} answers={data.customers} onChanged={refresh} />{stuck.length > 0 && <StuckList companyId={companyId} tasks={stuck} onChanged={refresh} />}<SuggestionList companyId={companyId} suggestions={data.suggestions} onChanged={refresh} /></>;
  const evening = now.getHours() >= EVENING && <Link to="/dashboard/day" className="ws-btn-secondary mt-3 max-lg:min-h-12 max-lg:w-full"><ReportsIcon className="h-5 w-5" /> See how today went</Link>;
  const checkin = <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={refresh} />;

  if (isPhone) {
    return (
      <>
        <PhoneHome
          title={title}
          note={note}
          setup={<>{joinRequests}{setup}</>}
          strand={strand}
          evening={evening}
          day={{ companyId, failed: data.attendance === null, log: myLog, closed, onMarked: refresh }}
          stuck={stuckList}
          items={items}
          tasksFailed={data.tasks === null}
          onCheckin={setCheckinFor}
          projects={has('PROJECTS') ? myProjects(data.projects, user?.id) : undefined}
          goals={goals ? data.objectives && companyGoals : undefined}
          cycle={data.cycle}
          team={data.members !== null && data.attendance !== null && members.map((m) => {
            const log = todayLogs.find((l) => l.user_id === m.user_id);
            return { id: m.user_id, name: m.profiles?.name || m.profiles?.username || 'Member', avatar: m.profiles?.avatar_url, at: log?.clock_in, state: log ? 'IN' : onLeave.has(m.user_id) ? 'LEAVE' : 'OUT' };
          })}
        />
        {checkin}
      </>
    );
  }

  return (
    <div className="space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title={title}
        description={note}
        actions={goals
          ? <Link to="/okrs" state={{ create: true }} className="ws-btn-secondary"><GoalsIcon className="h-4 w-4" /><span>New goal</span></Link>
          : <Link to="/tasks" state={{ create: true }} className="ws-btn-secondary"><TasksIcon className="h-4 w-4" /><span>New task</span></Link>}
      />

      <div className="!mt-3"><DayStrand {...strand} />{evening}</div>

      {joinRequests}
      {setup}

      <WorkLoop steps={loop} />

      <div className="grid grid-cols-1 items-start gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-16">
        <div className="min-w-0 space-y-8">
          {stuckList}
          <DoNext items={items} failed={data.tasks === null} onCheckin={setCheckinFor} />

          {goals && <section className="ws-section overflow-hidden" aria-labelledby="goal-pace">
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
          </section>}
        </div>

        <div className="space-y-8">
          <YourDay companyId={companyId} failed={data.attendance === null} log={myLog} closed={closed} onMarked={refresh} />

          {canManage && data.members !== null && data.attendance !== null && (
            <section className="ws-section p-4" aria-labelledby="team-today">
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
                        {log ? `In ${timeOf(log.clock_in)}`.trim() : onLeave.has(member.user_id) ? 'On leave' : closed.today ? 'Day off' : 'Not marked'}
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

      {checkin}
    </div>
  );
}
