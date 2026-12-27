import { useCallback, useEffect, useState } from 'react';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import { workToday } from '../utils/days';
import { checkinAgeLabel } from '../utils/okr';
import CheckinModal from '../components/okr/CheckinModal';
import { RouteSkeleton } from '../components/SkeletonLoader';
import HomeScreen from '../components/home/HomeScreen';
import StaffHome from '../components/home/StaffHome';
import CustomerAnswers from '../components/home/CustomerAnswers';
import StuckList from '../components/home/StuckList';
import { MySuggestions, SuggestionList } from '../components/home/Suggestions';
import { dayKey, dayNote, doNext, doneToday, closedDays, loadHome, openHome, stuckTasks, mergeHome, HOME_AREAS } from '../components/home/homeData';

/** Home for an employee: their tasks, their projects, their day. Nothing to set up or manage. */
export default function EmployeeHome() {
  const { user, activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  // A department manager also has their people's work and leave waiting for them.
  const { leadsDepartment, may } = usePermissions();
  const reviews = may('TASKS_APPROVE');
  const customers = may('CUSTOMERS_SEND');
  const has = useFeatures();
  const goals = has('GOALS');

  const [data, setData] = useState(null);
  const [checkinFor, setCheckinFor] = useState(null);
  const refresh = useCallback(() => loadHome(companyId, { reviews, customers }, goals).then((next) => setData(mergeHome(next))), [companyId, reviews, customers, goals]);

  useEffect(() => {
    let cancelled = false;
    openHome((next) => { if (!cancelled) setData(mergeHome(next)); }, companyId, { reviews, customers }, goals);
    return () => { cancelled = true; };
  }, [companyId, reviews, customers, goals]);
  useLive(refresh, HOME_AREAS);

  if (!data) return <RouteSkeleton />;

  const now = new Date();
  const today = dayKey(now);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(user?.name || user?.username || '').split(' ')[0];

  const items = doNext(data, user?.id, leadsDepartment, today);
  const stuck = leadsDepartment ? stuckTasks(data, user?.id) : [];
  const urgent = items.filter((i) => i.urgent).length + stuck.length + (data.customers?.wrong.length || 0);
  const mine = data.tasks && data.tasks.filter((t) => t.assigned_to === user?.id);
  const inReview = mine && mine.filter((t) => t.status === 'REVIEW').length;
  const myLog = (data.attendance || []).find((l) => l.user_id === user?.id && l.date === workToday());
  const closed = closedDays(data.holidays, today);
  const keyResults = data.keyResults || [];

  const title = `${greeting}${firstName ? `, ${firstName}` : ''}`;
  const finished = doneToday(data.tasks, user?.id, today);
  const note = dayNote(finished, urgent);
  const stuckList = leadsDepartment && <><CustomerAnswers companyId={companyId} answers={data.customers} onChanged={refresh} />{stuck.length > 0 && <StuckList companyId={companyId} tasks={stuck} onChanged={refresh} />}<SuggestionList companyId={companyId} suggestions={data.suggestions} onChanged={refresh} /></>;
  const suggest = <MySuggestions companyId={companyId} suggestions={data.suggestions} onChanged={refresh} />;
  const checkin = <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={refresh} />;

  const day = { companyId, failed: data.attendance === null, log: myLog, closed, onMarked: refresh };
  if (!leadsDepartment) {
    return (
      <>
        <StaffHome title={title} note={note} companyId={companyId} items={items} inReview={inReview || 0} tasksFailed={data.tasks === null} day={day} suggest={suggest} onChanged={refresh} onCheckin={setCheckinFor} projects={has('PROJECTS') ? data.projects : undefined} />
        {checkin}
      </>
    );
  }
  return (
    <>
      <HomeScreen
        title={title}
        note={note}

        day={day}
        stuck={stuckList}
        items={items}
        tasksFailed={data.tasks === null}
        onCheckin={setCheckinFor}
        projects={has('PROJECTS') ? data.projects : undefined}
        keyResults={keyResults.slice(0, 5).map((kr) => ({ keyResult: kr, note: checkinAgeLabel(kr) }))}
      />
      {checkin}
    </>
  );
}
