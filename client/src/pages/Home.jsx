import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { workToday } from '../utils/days';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import SetupSteps from '../components/SetupSteps';
import JoinRequests from '../components/people/JoinRequests';
import CheckinModal from '../components/okr/CheckinModal';
import { RouteSkeleton } from '../components/SkeletonLoader';
import { ReportsIcon } from '../components/Icons';
import HomeScreen from '../components/home/HomeScreen';
import CustomerAnswers from '../components/home/CustomerAnswers';
import StuckList from '../components/home/StuckList';
import { SuggestionList } from '../components/home/Suggestions';
import { dayKey, dayNote, doNext, doneToday, closedDays, loadHome, openHome, myProjects, plural, stuckTasks, mergeHome, HOME_AREAS } from '../components/home/homeData';
import EmployeeHome from './EmployeeHome';

const EVENING = 17; // from this hour Home offers the day at a glance

/** Employees and the people who run things need different screens, so Home is two screens. */
export default function Home() {
  const { canManage } = usePermissions();
  return canManage ? <ManagerHome /> : <EmployeeHome />;
}

function ManagerHome() {
  const { user, activeCompany } = useAuth();
  const { may, canInviteMembers, canCreateTask } = usePermissions();
  const reviews = may('TASKS_APPROVE');
  const customers = may('CUSTOMERS_SEND');
  const has = useFeatures();
  const goals = has('GOALS');
  const companyId = activeCompany?.id;

  const [data, setData] = useState(null);
  const [checkinFor, setCheckinFor] = useState(null);
  const refresh = useCallback(() => loadHome(companyId, { reviews, customers }, goals).then((next) => setData(mergeHome(next))), [companyId, reviews, customers, goals]);

  useEffect(() => {
    let cancelled = false;
    openHome((next) => { if (!cancelled) setData(mergeHome(next)); }, companyId, { reviews, customers }, goals);
    return () => { cancelled = true; };
  }, [companyId, reviews, customers, goals]);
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

  const items = doNext(data, user?.id, true, today);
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
  const showSetup = canInviteMembers && canCreateTask
    && data.members !== null && data.objectives !== null && data.tasks !== null
    && !(done.people && done.goal && done.task);

  const fresh = showSetup && !done.people && !done.task; // nothing can have happened yet

  const title = `${greeting}${firstName ? `, ${firstName}` : ''}`;
  const finished = doneToday(data.tasks, user?.id, today);
  const note = dayNote(finished, urgent);
  const joinRequests = canInviteMembers && <JoinRequests companyId={companyId} onJoined={refresh} />;
  const setup = showSetup && (
    <section aria-labelledby="setup" className="space-y-3">
      <h2 id="setup" className="ws-h">Finish setting up</h2>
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
  const evening = may('REPORTS_SEE') && now.getHours() >= EVENING && <Link to="/dashboard/day" className="ws-btn-secondary mt-3 max-lg:min-h-12 max-lg:w-full"><ReportsIcon className="h-5 w-5" /> See how today went</Link>;
  const checkin = <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={refresh} />;

  return (
    <>
      <HomeScreen
        title={title}
        note={fresh ? 'A few small steps and your team can start.' : note}
        fresh={fresh}
        setup={<>{joinRequests}{setup}</>}
        evening={!fresh && evening}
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
