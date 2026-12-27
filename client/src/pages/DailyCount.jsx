import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import useAsked from '../hooks/useAsked';
import { usePermissions } from '../hooks/usePermissions';
import { longDay, workToday } from '../utils/days';
import { formatNumber } from '../utils/okr';
import { monthBy, MONTHS_BACK } from '../utils/pay';
import AccessRestricted from '../components/AccessRestricted';
import { Spinner } from '../components/Brand';
import EmptyState from '../components/EmptyState';
import { PlusIcon } from '../components/Icons';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import { RouteSkeleton, SkeletonBody } from '../components/SkeletonLoader';
import CountEdit from '../components/counts/CountEdit';
import CountForm from '../components/counts/CountForm';
import MonthSwitch from '../components/pay/MonthSwitch';
import Avatar from '../components/ui/Avatar';

const MOST_CHECKED = 500; // at once, as on the server
const ROW = 'flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left sm:px-5';
const add = (sums, key, qty) => sums.set(key, (sums.get(key) || 0) + qty);

/** Who made how many of what (docs/daily-count.md): their own for everyone, and for whoever checks it also their people's. */
export default function DailyCount() {
  const { activeCompany, user } = useAuth();
  const { counts: sees } = usePermissions();
  const [params, setParams] = useSearchParams();
  const now = workToday().slice(0, 7);
  const asked = params.get('month');
  const month = /^\d{4}-\d{2}$/.test(asked || '') && asked <= now && asked >= monthBy(now, -MONTHS_BACK) ? asked : now;
  const setMonth = (next) => setParams(next === now ? {} : { month: next }, { replace: true });
  if (!sees) return <AccessRestricted message="The daily count is for people who are paid by number, and for whoever checks it." />;
  return <Counts key={activeCompany.id} path={`/companies/${activeCompany.id}/counts`} me={user.id} month={month} now={now} onMonth={setMonth} />;
}

function Counts({ path, me, month, now, onMonth }) {
  const [data, setData] = useState(null);
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState(null);
  const [checking, setChecking] = useState(false);
  const load = useCallback(async () => {
    const { data: answer } = await API.get(path, { params: { month } });
    return () => setData(answer);
  }, [path, month]);
  const { loading, failed, reload } = useLoad(load, ['counts']);
  const canWrite = Boolean(data) && (data.own.length > 0 || (data.writes_for.length > 0 && data.choices.length > 0));
  useAsked({ create: canWrite && (() => setWriting(true)) }, Boolean(data));
  if (failed && !data) return <LoadFailed onRetry={reload} />;
  if (!data) return <RouteSkeleton />;

  const { items, people, counts, writes_for: others } = data;
  const wrong = data.month !== month || loading;
  const itemName = (id) => items.find((i) => i.id === id)?.name || 'something';
  const personOf = (id) => people.find((p) => p.user_id === id) || { name: 'Someone who left' };
  const many = others.length > 0 || counts.some((c) => c.user_id !== me);
  const toCheck = counts.filter((c) => c.can_check && !c.checked);
  const days = [...new Set(counts.map((c) => c.day))];
  // What counts so far, per person and thing.
  const sums = new Map();
  counts.filter((c) => c.checked).forEach((c) => { if (!sums.has(c.user_id)) sums.set(c.user_id, new Map()); add(sums.get(c.user_id), c.item_id, c.qty); });
  const write = canWrite && <button type="button" onClick={() => setWriting(true)} className="ws-btn-primary"><PlusIcon className="h-4 w-4" /> Write down</button>;
  const checkAll = async () => {
    setChecking(true);
    try {
      await API.post(`${path}/check`, { counts: toCheck.slice(0, MOST_CHECKED).map(({ id, qty }) => ({ id, qty })) });
      toast.success('Checked');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
    }
    await reload({ quiet: true });
    setChecking(false);
  };
  const saved = (day) => { setWriting(false); setOpen(null); if (day && !day.startsWith(month)) onMonth(day.slice(0, 7)); else reload({ quiet: true }); };

  const row = (c, withDay) => {
    const may = c.can_check || (c.user_id === me && !c.checked);
    const person = personOf(c.user_id);
    const state = c.checked ? (c.said === null ? '' : `Wrote ${formatNumber(c.said)}`) : 'Waits for a check';
    const inside = (
      <>
        {many && <Avatar name={person.name} src={person.avatar_url} />}
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium text-fg first-letter:uppercase">{many ? person.name : itemName(c.item_id)}</span>
          {many && <span className="block break-words text-xs text-fg-3 first-letter:uppercase">{itemName(c.item_id)}</span>}
          {withDay ? <span className="block text-xs text-fg-3">{longDay(c.day)}</span> : state && <span className={`block text-xs ${c.checked ? 'text-fg-3' : 'text-warn'}`}>{state}</span>}
        </span>
        <span className="shrink-0 text-lg font-medium tabular-nums text-fg">{formatNumber(c.qty)}</span>
        {may ? <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /> : <span className="w-4 shrink-0" />}
      </>
    );
    return <li key={c.id}>{may ? <button type="button" onClick={() => setOpen(c)} className={`${ROW} active:bg-surface-2 lg:hover:bg-surface-2/60`}>{inside}</button> : <div className={ROW}>{inside}</div>}</li>;
  };

  return (
    <div className="w-full max-w-4xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Daily count" description="How much was made each day. Pay by number follows it." actions={write} />
      {!wrong && toCheck.length > 0 && (
        <section aria-labelledby="to-check" className="ws-section">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0"><h2 id="to-check" className="ws-h">To check</h2><p className="text-xs text-fg-3">Not in the pay yet.</p></div>
            <button type="button" onClick={checkAll} disabled={checking} className="ws-btn-secondary shrink-0">{checking && <Spinner className="w-4" />}All are right</button>
          </div>
          <ul className="divide-y divide-line border-t border-line">{toCheck.map((c) => row(c, true))}</ul>
        </section>
      )}
      <section aria-label="The month" className="ws-section">
        <div className="border-b border-line p-4 sm:p-5"><MonthSwitch month={month} now={now} onMonth={onMonth} /></div>
        {wrong ? <div className="p-4"><SkeletonBody rows={3} /></div> : sums.size === 0 ? (
          counts.length ? <p className="px-4 py-4 text-sm text-fg-3 sm:px-5">Nothing is checked yet this month.</p>
            : <EmptyState scene="tasks" title="Nothing written down" description={canWrite ? 'Write down how much was made, at the end of each day.' : 'What is made will show here.'} />
        ) : (
          <ul aria-label="Together" className="divide-y divide-line">
            {[...sums].sort(([a], [b]) => personOf(a).name.localeCompare(personOf(b).name)).map(([id, made]) => (
              <li key={id} className="px-4 py-3 sm:px-5">
                {many && <p className="mb-1 text-sm font-medium text-fg">{personOf(id).name}</p>}
                <dl className="flex flex-wrap gap-x-6 gap-y-1">
                  {[...made].map(([item, qty]) => <div key={item} className="flex items-baseline gap-1.5"><dt className="order-2 text-xs text-fg-3">{itemName(item)}</dt><dd className="text-lg font-medium tabular-nums text-fg">{formatNumber(qty)}</dd></div>)}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
      {!wrong && days.map((day) => (
        <section key={day} aria-labelledby={`day-${day}`} className="ws-section">
          <h2 id={`day-${day}`} className="px-4 pb-2 pt-4 text-sm font-medium text-fg-2 sm:px-5">{longDay(day)}</h2>
          <ul className="divide-y divide-line border-t border-line">{counts.filter((c) => c.day === day).map((c) => row(c, false))}</ul>
        </section>
      ))}
      {writing && <CountForm path={path} data={data} me={me} onClose={() => setWriting(false)} onSaved={saved} />}
      {open && <CountEdit path={path} count={open} name={itemName(open.item_id)} who={personOf(open.user_id).name} mine={open.user_id === me} onClose={() => setOpen(null)} onSaved={() => saved()} />}
    </div>
  );
}
