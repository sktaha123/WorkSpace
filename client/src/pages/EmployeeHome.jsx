import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import { checkinAgeLabel } from '../utils/okr';
import { useIsPhone } from '../hooks/useIsPhone';
import PageHeader from '../components/PageHeader';
import CheckinModal from '../components/okr/CheckinModal';
import { RouteSkeleton } from '../components/SkeletonLoader';
import PhoneHome from '../components/phone/PhoneHome';
import StaffHome from '../components/phone/StaffHome';
import MyProjects from '../components/home/MyProjects';
import DayStrand from '../components/home/DayStrand';
import DoNext from '../components/home/DoNext';
import CustomerAnswers from '../components/home/CustomerAnswers';
import StuckList from '../components/home/StuckList';
import { MySuggestions, SuggestionList } from '../components/home/Suggestions';
import YourDay from '../components/home/YourDay';
import { dayKey, dayNote, doNext, doneToday, closedDays, loadHome, stuckTasks, mergeHome, HOME_AREAS } from '../components/home/homeData';

function Tile({ label, value, tone = 'text-fg', to }) {
  return (
    <Link to={to} className="flex flex-col transition-opacity hover:opacity-75">
      <span className={`font-display font-medium text-3xl !leading-none tracking-tight tabular-nums ${tone}`}>{value ?? '–'}</span>
      <span className="mt-2 text-xs text-fg-3">{label}</span>
    </Link>
  );
}

/** Home for an employee: their tasks, their projects, their day. Nothing to set up or manage. */
export default function EmployeeHome() {
  const { user, activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  // A department manager also has their people's work and leave waiting for them.
  const { leadsDepartment } = usePermissions();
  const has = useFeatures();
  const goals = has('GOALS');

  const isPhone = useIsPhone();
  const [data, setData] = useState(null);
  const [checkinFor, setCheckinFor] = useState(null);
  const refresh = useCallback(() => loadHome(companyId, leadsDepartment, goals).then((next) => setData(mergeHome(next))), [companyId, leadsDepartment, goals]);

  useEffect(() => {
    let cancelled = false;
    loadHome(companyId, leadsDepartment, goals).then((result) => { if (!cancelled) setData(result); });
    return () => { cancelled = true; };
  }, [companyId, leadsDepartment, goals]);
  useLive(refresh, HOME_AREAS);

  if (!data) return <RouteSkeleton />;

  const now = new Date();
  const today = dayKey(now);
  const utcToday = now.toISOString().slice(0, 10);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(user?.name || user?.username || '').split(' ')[0];

  const items = doNext(data, user?.id, leadsDepartment, today);
  const stuck = leadsDepartment ? stuckTasks(data, user?.id) : [];
  const urgent = items.filter((i) => i.urgent).length + stuck.length + (data.customers?.wrong.length || 0);
  const mine = data.tasks && data.tasks.filter((t) => t.assigned_to === user?.id);
  const open = mine && mine.filter((t) => t.status !== 'COMPLETED' && t.status !== 'REVIEW');
  const overdue = open && open.filter((t) => t.deadline && String(t.deadline).slice(0, 10) < today).length;
  const inReview = mine && mine.filter((t) => t.status === 'REVIEW').length;
  const myLog = (data.attendance || []).find((l) => l.user_id === user?.id && (l.date === today || l.date === utcToday));
  const closed = closedDays(data.holidays, today);
  const keyResults = data.keyResults || [];

  const title = `${greeting}${firstName ? `, ${firstName}` : ''}`;
  const finished = doneToday(data.tasks, user?.id, today);
  const strand = { done: finished, total: finished + urgent };
  const note = dayNote(finished, urgent);
  const stuckList = leadsDepartment && <><CustomerAnswers companyId={companyId} answers={data.customers} onChanged={refresh} />{stuck.length > 0 && <StuckList companyId={companyId} tasks={stuck} onChanged={refresh} />}<SuggestionList companyId={companyId} suggestions={data.suggestions} onChanged={refresh} /></>;
  const suggest = !leadsDepartment && <MySuggestions companyId={companyId} suggestions={data.suggestions} onChanged={refresh} />;
  const checkin = <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={refresh} />;

  const day = { companyId, failed: data.attendance === null, log: myLog, closed, onMarked: refresh };
  if (isPhone && !leadsDepartment) {
    return (
      <>
        <StaffHome title={title} note={note} strand={strand} companyId={companyId} items={items} inReview={inReview || 0} tasksFailed={data.tasks === null} day={day} suggest={suggest} onChanged={refresh} onCheckin={setCheckinFor} />
        {checkin}
      </>
    );
  }
  if (isPhone) {
    return (
      <>
        <PhoneHome
          title={title}
          note={note}
          strand={strand}
          counts={[
            { label: 'Open tasks', value: open && open.length, to: '/tasks' },
            { label: 'Overdue', value: overdue, to: '/tasks', tone: 'text-bad' },
            { label: 'In review', value: inReview, to: '/tasks' },
          ]}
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

  return (
    <div className="space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title={title}
        description={note}
      />

      <DayStrand {...strand} className="!mt-3" />

      <div className="grid grid-cols-3 gap-x-4 border-y border-line py-4 lg:gap-x-8 lg:py-6">
        <Tile label="Open tasks" value={open?.length} to="/tasks" />
        <Tile label="Overdue" value={overdue} tone={overdue ? 'text-bad' : 'text-fg'} to="/tasks" />
        <Tile label="With your manager" value={inReview} to="/tasks" />
      </div>

      <div className="grid grid-cols-1 items-start gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-16">
        <div className="min-w-0 space-y-8">
          {stuckList}
          <DoNext items={items} failed={data.tasks === null} onCheckin={setCheckinFor} />

          {has('PROJECTS') && <MyProjects projects={data.projects} />}
          {suggest}
        </div>

        <div className="space-y-8">
          <YourDay companyId={companyId} failed={data.attendance === null} log={myLog} closed={closed} onMarked={refresh} />

          {keyResults.length > 0 && (
            <section className="ws-section overflow-hidden" aria-labelledby="my-goals">
              <h2 id="my-goals" className="border-b border-line px-4 py-3.5 text-sm font-semibold text-fg">My key results</h2>
              <ul className="divide-y divide-line">
                {keyResults.slice(0, 5).map((kr) => (
                  <li key={kr.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">{kr.title}</span>
                      <span className="block truncate text-xs text-fg-3">{checkinAgeLabel(kr)}</span>
                    </span>
                    <button type="button" className="ws-btn-secondary shrink-0 !px-2.5 !py-1 !text-xs" onClick={() => setCheckinFor(kr)}>Check in</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {checkin}
    </div>
  );
}
