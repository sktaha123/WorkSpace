import { useCallback, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/confirmStore';
import useLoad from '../hooks/useLoad';
import { usePermissions } from '../hooks/usePermissions';
import { ago } from '../utils/ago';
import { longDay } from '../utils/days';
import { stuckText } from '../utils/stuck';
import AccessRestricted from '../components/AccessRestricted';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import { SkeletonBody } from '../components/SkeletonLoader';
import { Section } from '../components/home/HomeScreen';
import ProofPhoto from '../components/photos/ProofPhoto';
import SendDay from '../components/receipts/SendDay';
import { dayPageUrl } from '../components/receipts/receiptUrl';
import Avatar from '../components/ui/Avatar';

const AREAS = ['tasks'];
const clockTime = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const timesOf = ({ from, to }) => {
  if (!from) return null;
  const [first, last] = [clockTime(from), clockTime(to)];
  return first === last ? first : `${first} to ${last}`;
};

function Work({ task, isToday }) {
  const about = {
    DONE: { text: task.person ? `Done by ${task.person.name}` : 'Done', tone: 'text-fg-3' },
    WAITING: { text: `${task.person?.name || 'Someone'} sent it, not approved yet`, tone: 'text-warn' },
    STUCK: { text: `Stuck: ${stuckText(task)}`, tone: 'text-warn' },
    OPEN: { text: [isToday ? 'Not finished' : 'Not finished that day', task.person?.name].filter(Boolean).join(', '), tone: 'text-fg-3' },
  }[task.state];
  return (
    <li className="px-4 py-4 sm:px-5">
      <Link to="/tasks" state={{ openTask: task.id }} className="flex items-start gap-3 active:opacity-60">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm text-fg">{task.title}</span>
          <span className={`mt-0.5 block break-words text-xs ${about.tone}`}>{about.text}</span>
        </span>
        {task.at && <span className="shrink-0 tabular-nums text-xs leading-5 text-fg-3">{clockTime(task.at)}</span>}
        {task.state === 'DONE' && <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" strokeWidth={2.5} aria-label="Approved" />}
      </Link>
      {task.photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {task.photos.map((p) => <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open the photo of ${task.title}`}><ProofPhoto url={p.url} kind={p.kind} takenAt={p.taken_at} note={p.time_known ? null : 'Phone time'} /></a></li>)}
        </ul>
      )}
    </li>
  );
}

/** Everything done for one customer on one day, for owners, admins and managers (docs/site-diary.md). */
export default function CustomerDay() {
  const { mayAll } = usePermissions();
  const [search] = useSearchParams();
  if (!mayAll('CUSTOMERS_SEND')) return <AccessRestricted message="This page is for people who send work to customers. The owner decides who that is." />;
  // Without a day and a customer there is nothing to show: the day has the list.
  return search.get('day') && search.get('customer') ? <Diary /> : <Navigate to="/dashboard/day" replace />;
}

function Diary() {
  const { activeCompany } = useAuth();
  const confirm = useConfirm();
  const [search] = useSearchParams();
  const [day, customer] = [search.get('day') || '', search.get('customer') || ''];
  const [data, setData] = useState(null);
  const [sending, setSending] = useState(false);
  const path = `/companies/${activeCompany?.id}/dashboard/day`;
  const load = useCallback(async () => {
    const res = await API.get(`${path}/customer`, { params: { day, customer } });
    return () => setData(res.data);
  }, [path, day, customer]);
  const { loading, failed, reload } = useLoad(load, AREAS);

  const turnOff = async () => {
    if (!(await confirm({ title: 'Turn off this page?', message: `${data.page.customer} can no longer open it.`, confirmLabel: 'Turn off', tone: 'danger' }))) return;
    try {
      await API.delete(`${path}/pages/${data.page.id}`);
      toast.success('The page is off');
      reload({ quiet: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not turn off the page.');
    }
  };

  const { diary, page } = data || {};
  const of = (...states) => diary.tasks.filter((t) => states.includes(t.state));
  const isToday = data?.today === day;
  const done = diary ? of('DONE') : [];
  return (
    <div className="space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <Link to={`/dashboard/day?day=${day}`} className="inline-flex items-center gap-1 text-sm text-fg-3 hover:text-fg max-lg:hidden"><ChevronLeft className="h-4 w-4" /> The whole day</Link>
      <PageHeader title={diary?.customer || customer} description={/^\d{4}-\d\d-\d\d$/.test(day) ? longDay(day) : ''} keepDescription />
      {failed ? <LoadFailed onRetry={reload} /> : loading || !data ? <SkeletonBody shape="cards" /> : !diary ? (
        <EmptyState scene="tasks" title="Nothing for this customer on this day" description="Work shows up here when a task has their name on it." />
      ) : (
        <div className="grid grid-cols-1 items-start gap-y-3 lg:gap-y-4 lg:grid-cols-[3fr_2fr] lg:gap-x-4">
          <div className="min-w-0 space-y-3 lg:space-y-4 lg:order-last">
            <section aria-labelledby="day-send" className="px-4 sm:px-5 max-lg:px-0">
              <h2 id="day-send" className="sr-only">Send to customer</h2>
              {page && <p className="mb-3 text-sm text-fg-2">Sent {ago(page.created_at)}. {page.opened_at ? `Opened ${ago(page.opened_at)}.` : 'Not opened yet.'}</p>}
              {done.length > 0 ? (
                <button type="button" onClick={() => setSending(true)} className={`${page ? 'ws-btn-secondary' : 'ws-btn-primary'} min-h-12 w-full`}>{page ? 'Send a new one' : 'Send to customer'}</button>
              ) : <p className="text-sm text-fg-3">When work is approved, you can send this day to {diary.customer}.</p>}
              {page && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <a href={`${dayPageUrl(page)}?preview=1`} target="_blank" rel="noreferrer" className="ws-btn-secondary min-h-12">See the page</a>
                  <button type="button" onClick={turnOff} className="ws-btn-secondary min-h-12">Turn off</button>
                </div>
              )}
            </section>
            {diary.people.length > 0 && (
              <Section id="day-people" title="Who worked">
                <ul className="divide-y divide-line">
                  {diary.people.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <Avatar name={p.name} src={p.avatar_url} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.name}</span>
                      {timesOf(p) && <span className="shrink-0 tabular-nums text-xs text-fg-3">{timesOf(p)}</span>}
                    </li>
                  ))}
                </ul>
                <p className="px-4 pt-1 text-xs text-fg-3 sm:px-5">Times of their photos, ticked steps and sent work.</p>
              </Section>
            )}
          </div>
          <div className="min-w-0 space-y-3 lg:space-y-4">
            {(done.length > 0 || of('WAITING').length > 0) && (
              <Section id="day-done" title="Finished" {...(of('WAITING').length ? { to: '/verifications', link: 'Approve' } : {})}>
                <ul className="divide-y divide-line">{of('DONE', 'WAITING').map((t) => <Work key={t.id} task={t} />)}</ul>
              </Section>
            )}
            {of('STUCK', 'OPEN').length > 0 && (
              <Section id="day-open" title="Not finished">
                <ul className="divide-y divide-line">{of('STUCK', 'OPEN').map((t) => <Work key={t.id} task={t} isToday={isToday} />)}</ul>
              </Section>
            )}
          </div>
        </div>
      )}
      {sending && <SendDay company={activeCompany} day={day} customer={diary.customer} phone={diary.phone} tasks={done} last={page} onMade={() => reload({ quiet: true })} onClose={() => setSending(false)} />}
    </div>
  );
}
