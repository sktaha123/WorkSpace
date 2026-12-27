import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Share } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import { usePermissions } from '../hooks/usePermissions';
import { addDays as add, dayText, longDay } from '../utils/days';
import { todayAmounts } from '../utils/okr';
import { stuckText } from '../utils/stuck';
import { useIsPhone } from '../hooks/useIsPhone';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import AccessRestricted from '../components/AccessRestricted';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import { SkeletonBody } from '../components/SkeletonLoader';
import { plural } from '../components/home/homeData';
import TodayTargets from '../components/home/TodayTargets';
import { Section, Team } from '../components/home/HomeScreen';
import { takenText } from '../components/photos/ProofPhoto';
import Avatar from '../components/ui/Avatar';
import ThreadCheck from '../components/ui/ThreadCheck';

const AREAS = ['tasks', 'okrs', 'attendance', 'company'];
const LOOK_BACK_DAYS = 30; // as the server allows
const SHARED = 10;

const firstName = (person) => person?.name?.split(' ')[0];
const about = (task) => [task.person?.name || 'Assigned to nobody', task.customer && `for ${task.customer}`].filter(Boolean).join(', ');
const headline = ({ finished, left }, isToday) => {
  if (!finished.length && !left.length) return isToday ? 'Nothing finished yet' : 'Nothing finished';
  return [`${finished.length} finished`, left.length && `${left.length} left`].filter(Boolean).join(', ');
};

/** The day as a WhatsApp message. */
const messageOf = (company, summary) => {
  const list = (title, tasks) => (tasks.length ? ['', `*${title}*`,
    ...tasks.slice(0, SHARED).map((t) => `- ${t.title}${t.person ? ` (${firstName(t.person)})` : ''}`),
    ...(tasks.length > SHARED ? [`and ${tasks.length - SHARED} more`] : [])] : []);
  return [
    `*${company}, ${longDay(summary.day)}*`,
    `${plural(summary.finished.length, 'task', 'tasks')} finished. ${summary.holiday ? `Closed for ${summary.holiday}, ${summary.inCount} in.` : `${summary.inCount} of ${summary.people.length} in.`}`,
    ...(summary.goals || []).map((g) => { const { done, target } = todayAmounts(g, g); return `${g.title}: ${done} of ${target} today`; }),
    ...list('Finished', summary.finished),
    ...list('Not finished', summary.left),
  ].join('\n');
};

function Finished({ tasks, isToday }) {
  const photos = tasks.filter((t) => t.photo);
  return (
    <Section id="finished" title="Finished" to="/verifications" link={tasks.some((t) => t.waiting) ? 'Approve' : 'Reviews'}>
      {tasks.length === 0 ? <EmptyState small scene="tasks" title={isToday ? 'Finished work shows up here during the day.' : 'No task was finished on this day.'} /> : (
        <>
          {photos.length > 0 && (
            <ul aria-label="Photos of the work" className="flex gap-3 overflow-x-auto px-4 pt-4 [scrollbar-width:none] sm:px-5">
              {photos.map((t) => (
                <li key={t.id} className="w-40 shrink-0">
                  <Link to="/tasks" state={{ openTask: t.id }} className="block active:opacity-70">
                    <img src={t.photo.url} alt={`Finished: ${t.title}`} className="aspect-[4/3] w-full rounded-xl bg-surface-2 object-cover" />
                    <span className="mt-1.5 block truncate text-xs text-fg-2">{firstName(t.person)}, <span className="tabular-nums">{takenText(t.photo.taken_at)}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ul className="divide-y divide-line">
            {tasks.map((t) => (
              <li key={t.id}>
                <Link to="/tasks" state={{ openTask: t.id }} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2">
                  <Avatar name={t.person?.name || '?'} src={t.person?.avatar_url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-fg">{t.title}</span>
                    <span className="block truncate text-xs text-fg-3">{about(t)}</span>
                  </span>
                  {t.waiting ? <span className="shrink-0 text-xs text-warn">To approve</span> : <Check className="h-4 w-4 shrink-0 text-ok" strokeWidth={2.5} aria-label="Approved" />}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function Left({ tasks, today, companyId, onMoved }) {
  const [moving, setMoving] = useState(null);
  const move = async (task) => {
    setMoving(task.id);
    try {
      await API.patch(`/companies/${companyId}/tasks/${task.id}/status`, { deadline: add(today, 1) });
      toast.success(task.person ? `Moved. ${firstName(task.person)} will see it.` : 'Moved to tomorrow');
      await onMoved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not move the task.');
    }
    setMoving(null);
  };
  const when = (due) => (due === today ? 'Due today' : due < today ? `Late since ${dayText(due, { day: 'numeric', month: 'short' })}` : null);
  return (
    <Section id="left" title="Not finished" to="/tasks" link="My work">
      {tasks.length === 0 ? <EmptyState small scene="rest" title="Nothing is left over from today." /> : (
        <ul className="divide-y divide-line">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <Link to="/tasks" state={{ openTask: t.id }} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-60">
                <Avatar name={t.person?.name || '?'} src={t.person?.avatar_url} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{t.title}</span>
                  <span className="block truncate text-xs text-fg-3">{about(t)}</span>
                  {t.stuck_reason && <span className="block break-words text-xs text-warn">Stuck: {stuckText(t)}</span>}
                  {t.due && when(t.due) && <span className={`block text-xs ${t.due < today ? 'text-bad' : 'text-fg-3'}`}>{when(t.due)}</span>}
                </span>
              </Link>
              {t.due && t.due <= today && (
                <button type="button" disabled={moving === t.id} onClick={() => move(t)} className="ws-btn-secondary shrink-0 !px-3 !text-xs" aria-label={`Move ${t.title} to tomorrow`}>To tomorrow</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** What was done for each customer. A tap opens their day (docs/site-diary.md). */
function WorkFor({ customers, day, hint }) {
  if (!customers.length && !hint) return null;
  const line = (c) => [
    c.done && `${c.done} finished`, c.waiting && `${c.waiting} to approve`, c.stuck && `${c.stuck} stuck`, c.open && `${c.open} not finished`,
    c.photos && plural(c.photos, 'photo', 'photos'),
  ].filter(Boolean).join(', ');
  return (
    <Section id="work-for" title="Work for customers">
      {customers.length === 0 ? <p className="px-4 py-4 text-sm text-fg-3 sm:px-5">Write the customer on a task, and everything done for them shows here.</p> : (
        <ul className="divide-y divide-line">
          {customers.map((c) => (
            <li key={c.customer}>
              <Link to={`/dashboard/day/customer?${new URLSearchParams({ day, customer: c.customer })}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{c.customer}</span>
                  <span className={`block truncate text-xs ${c.stuck ? 'text-warn' : 'text-fg-3'}`}>{line(c)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Customers({ answers }) {
  if (!answers.length) return null;
  return (
    <Section id="customers-today" title="What customers said">
      <ul className="divide-y divide-line">
        {answers.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            {a.answer === 'GOOD' && <ThreadCheck className="h-5 w-8 shrink-0" />}
            <span className="min-w-0">
              <span className={`block text-sm ${a.answer === 'GOOD' ? 'text-fg' : 'text-bad'}`}>{a.customer} {a.answer === 'GOOD' ? 'is happy' : 'says something is wrong'}</span>
              <span className="block truncate text-xs text-fg-3">{a.title}</span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Tomorrow({ due, away, holiday }) {
  const names = away.length > 3 ? `${away.slice(0, 3).join(', ')} and ${away.length - 3} more are` : `${away.join(' and ')} ${away.length === 1 ? 'is' : 'are'}`;
  return (
    <Section id="tomorrow" title="Tomorrow" to="/calendar" link="Calendar">
      <p className="px-4 py-4 text-sm text-fg-2 sm:px-5">
        {holiday && `Closed: ${holiday}. `}{due ? `${plural(due, 'task is', 'tasks are')} due.` : 'Nothing is due yet.'}{away.length > 0 && ` ${names} on leave.`}
      </p>
    </Section>
  );
}

/** One day on one screen, for owners, admins and managers (docs/day-summary.md). The evening alert opens it. */
export default function DaySummary() {
  const { may } = usePermissions();
  return may('REPORTS_SEE') ? <Summary /> : <AccessRestricted message="This page is for people who see reports. The owner decides who that is." />;
}

function Summary() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  // In the address, so coming back from a customer opens the same day. None: today, as the server knows it.
  const [search, setSearch] = useSearchParams();
  const day = search.get('day');
  const [summary, setSummary] = useState(null);
  const [first, setFirst] = useState(null);
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/dashboard/day${day ? `?day=${day}` : ''}`);
    return () => {
      setSummary(data.summary);
      // The part to start with. Kept, so that finishing a task does not change what someone is looking at.
      setFirst((before) => before || (!data.summary.finished.length && data.summary.left.length ? 'left' : 'finished'));
    };
  }, [companyId, day]);
  const { loading, failed, refreshing, reload } = useLoad(load, AREAS);

  const total = summary ? summary.finished.length + summary.left.length : 0;
  const isToday = !summary || summary.day === summary.today;
  const go = (count) => {
    const next = add(summary.day, count);
    const params = new URLSearchParams(search);
    if (next === summary.today) params.delete('day'); else params.set('day', next);
    setSearch(params, { replace: true });
  };
  const isPhone = useIsPhone();
  const customers = summary && (summary.workFor?.length > 0 || summary.customers.length > 0 || (isToday && total > 0));
  // A phone shows one part at a time, a computer has room for all of them.
  const views = summary ? [
    { value: 'finished', label: 'Finished', count: summary.finished.length },
    ...(isToday ? [{ value: 'left', label: 'Not finished', count: summary.left.length }] : []),
    ...(customers ? [{ value: 'customers', label: 'Customers', count: summary.workFor?.length }] : []),
    { value: 'team', label: 'Team', count: summary.inCount },
    ...(summary.tomorrow ? [{ value: 'tomorrow', label: 'Tomorrow' }] : []),
  ] : [];
  const [view, open] = useView(views, first);
  const show = (value) => !isPhone || view === value;
  const arrows = summary && (
    <div className="flex shrink-0 gap-2">
      <button type="button" onClick={() => go(-1)} disabled={refreshing || summary.day <= add(summary.today, -LOOK_BACK_DAYS)} aria-label="The day before" className="ws-btn-secondary !px-3"><ChevronLeft className="h-4 w-4" /></button>
      <button type="button" onClick={() => go(1)} disabled={refreshing || isToday} aria-label="The next day" className="ws-btn-secondary !px-3"><ChevronRight className="h-4 w-4" /></button>
    </div>
  );

  return (
    <div className="space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title={isToday ? 'Today' : dayText(summary.day, { weekday: 'long' })} description={summary ? (isToday || isPhone ? longDay(summary.day) : dayText(summary.day, { day: 'numeric', month: 'long' })) : ''} keepDescription />
      {failed ? <LoadFailed onRetry={reload} /> : loading || !summary ? <SkeletonBody shape="cards" /> : (
        <div aria-busy={refreshing} className={`space-y-3 transition-opacity delay-150 lg:space-y-4 ${refreshing ? 'opacity-50' : ''}`}>
          <div className="ws-section p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <p className="min-w-0 text-[2rem] font-medium leading-[1.05] tracking-[-0.045em] lg:text-3xl text-fg">{headline(summary, isToday)}</p>
              {arrows}
            </div>
            {summary.holiday && <p className="mt-1 text-sm text-fg-2">{isToday ? 'Closed today' : 'Closed'}: {summary.holiday}</p>}
            <a href={`https://wa.me/?text=${encodeURIComponent(messageOf(activeCompany.name, summary))}`} target="_blank" rel="noreferrer" className="ws-btn-secondary mt-3 max-lg:min-h-12 max-lg:w-full"><Share className="h-4 w-4" /> Share on WhatsApp</a>
          </div>
          {summary.goals?.length > 0 && <TodayTargets title="Goals today" targets={summary.goals.map((g) => ({ key: g.id, title: g.title, to: `/okrs/${g.goal_id}`, keyResult: g, today: g, people: g.people }))} />}
          {isPhone && <PageTabs views={views} view={view} onChange={open} />}
          <div className="grid grid-cols-1 items-start gap-y-3 lg:gap-y-4 lg:grid-cols-2 lg:gap-x-4">
            <div className="min-w-0 space-y-3 lg:space-y-4">
              {show('finished') && <Finished tasks={summary.finished} isToday={isToday} />}
              {show('customers') && <WorkFor customers={summary.workFor || []} day={summary.day} hint={isToday && total > 0} />}
              {show('customers') && <Customers answers={summary.customers} />}
            </div>
            <div className="min-w-0 space-y-3 lg:space-y-4">
              {isToday && show('left') && <Left tasks={summary.left} today={summary.today} companyId={companyId} onMoved={() => reload({ quiet: true })} />}
              {show('team') && <Team people={summary.people} title="Who was in" closed={Boolean(summary.holiday)} />}
              {summary.tomorrow && show('tomorrow') && <Tomorrow {...summary.tomorrow} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
