import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Lock } from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import useAsked from '../hooks/useAsked';
import { usePermissions } from '../hooks/usePermissions';
import { dayText, workToday } from '../utils/days';
import { isCounted, monthBy, MONTHS_BACK, paidMoney, ruleText } from '../utils/pay';
import { money } from '../utils/work';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import { PlusIcon } from '../components/Icons';
import { SkeletonBody, RouteSkeleton } from '../components/SkeletonLoader';
import MonthSwitch from '../components/pay/MonthSwitch';
import PayLines from '../components/pay/PayLines';
import PersonPay from '../components/pay/PersonPay';
import RuleEdit from '../components/pay/RuleEdit';
import RuleForm from '../components/pay/RuleForm';
import Avatar from '../components/ui/Avatar';
import Segmented from '../components/ui/Segmented';

const AREAS = ['tasks', 'attendance', 'okrs', 'counts']; // what pay is counted from
const ROW = 'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left sm:px-5';

/** Pay and bonuses (docs/pay.md): everyone's for the owner, and for each person their own. */
export default function Pay() {
  const { activeCompany } = useAuth();
  const { isOwner } = usePermissions();
  const [params, setParams] = useSearchParams();
  const now = workToday().slice(0, 7);
  const asked = params.get('month');
  const month = /^\d{4}-\d{2}$/.test(asked || '') && asked <= now && asked >= monthBy(now, -MONTHS_BACK) ? asked : now;
  const setMonth = (next) => setParams(next === now ? {} : { month: next }, { replace: true });
  const Page = isOwner ? Everyone : Mine;
  return <Page key={activeCompany.id} path={`/companies/${activeCompany.id}/pay`} month={month} now={now} onMonth={setMonth} />;
}

const paidOn = (paid) => `Paid ${dayText(paid.at.slice(0, 10), { day: 'numeric', month: 'short' })}`;

/** To where the numbers are written down that some rules count. */
function CountLink({ month, now, waiting }) {
  return (
    <Link to={month === now ? '/counts' : `/counts?month=${month}`} className="ws-section flex min-h-16 items-center gap-3 px-4 py-3 active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2/60">
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-fg">Daily count</span><span className={`block text-xs ${waiting ? 'text-warn' : 'text-fg-3'}`}>{waiting ? `${waiting} ${waiting === 1 ? 'number waits' : 'numbers wait'} for a check. Until then they are not in the pay.` : 'Write down how much everyone made.'}</span></span>
      <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
    </Link>
  );
}

function Everyone({ path, month, now, onMonth }) {
  const { activeCompany, refreshProfile } = useAuth();
  const [data, setData] = useState(null);
  const [staff, setStaff] = useState([]);
  const [view, setView] = useState('PEOPLE');
  const [person, setPerson] = useState(null);
  const [rule, setRule] = useState(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    const [pay, company] = await Promise.all([API.get(path, { params: { month } }), API.get(path.replace(/\/pay$/, ''))]);
    return () => {
      setData(pay.data);
      setStaff((company.data.company?.company_members || []).map((m) => ({ user_id: m.user_id, role: m.role, name: m.profiles?.name || 'Someone', avatar_url: m.profiles?.avatar_url })));
    };
  }, [path, month]);
  const { loading, failed, reload } = useLoad(load, AREAS);
  useAsked({ create: () => setAdding(true) }, Boolean(data));
  if (failed && !data) return <LoadFailed onRetry={reload} />;
  if (!data) return <RouteSkeleton />;

  const { rules, over, waiting = {} } = data;
  const unchecked = Object.values(waiting).reduce((sum, n) => sum + n, 0);
  const wrong = data.month !== month || loading; // another month is on its way
  // Everyone in the company, so that an advance can be given to whoever has nothing yet.
  const rows = [...data.people, ...staff.filter((s) => s.role !== 'OWNER' && !data.people.some((p) => p.user_id === s.user_id)).map((s) => ({ ...s, lines: [], total: 0, paid: null, active: true }))];
  const due = rows.filter((r) => !r.paid).reduce((sum, r) => sum + r.total, 0);
  const paid = rows.filter((r) => r.paid).reduce((sum, r) => sum + r.total, 0);
  const nameOf = (id) => (id ? staff.find((s) => s.user_id === id)?.name || data.people.find((p) => p.user_id === id)?.name || 'Someone who left' : 'Everyone');
  const add = <button type="button" onClick={() => setAdding(true)} className="ws-btn-primary"><PlusIcon className="h-4 w-4" /> Add a rule</button>;
  const open = rows.find((r) => r.user_id === person);
  const nothing = !rules.length && !data.people.length && month === now;
  const saved = () => { setAdding(false); setRule(null); reload({ quiet: true }); refreshProfile(); }; // the first rule by number brings the Daily count into the menu

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Pay" description="What everyone earned, worked out from your own rules." actions={!nothing && add} />
      {nothing ? (
        <section className="ws-section"><EmptyState scene="people" title="No pay rules yet" description="Say how people are paid: a salary, an amount for each piece, day or hour, a share of their work, or a bonus. The app then adds up every month." action={add} /></section>
      ) : (
        <>
          <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'PEOPLE', label: 'People' }, { value: 'RULES', label: `Rules ${rules.length}` }]} />
          {(rules.some(isCounted) || unchecked > 0) && !wrong && <CountLink month={month} now={now} waiting={unchecked} />}
          {view === 'PEOPLE' ? (
            <section aria-label="People" className="ws-section">
              <div className="space-y-4 border-b border-line p-4 sm:p-5">
                <MonthSwitch month={month} now={now} onMonth={onMonth} />
                {!wrong && (
                  <div className="text-center sm:text-left">
                    <p className="ws-big tabular-nums text-fg">{money(activeCompany, due)}</p>
                    <p className="mt-1 text-sm text-fg-3">{due === 0 && paid ? 'Everyone is paid' : over ? 'To pay' : 'To pay, so far'}{paid > 0 && due !== 0 && `. ${money(activeCompany, paid)} is paid`}</p>
                  </div>
                )}
              </div>
              {wrong ? <div className="p-4"><SkeletonBody rows={4} /></div> : (
                <ul className="divide-y divide-line">
                  {rows.map((row) => (
                    <li key={row.user_id}>
                      <button type="button" onClick={() => setPerson(row.user_id)} className={`${ROW} active:bg-surface-2 lg:hover:bg-surface-2/60`}>
                        <Avatar name={row.name} src={row.avatar_url} />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-fg">{row.name}</span><span className={`block text-xs ${row.paid ? 'text-ok' : 'text-fg-3'}`}>{row.paid ? paidOn(row.paid) : !row.lines.length ? 'Nothing yet' : row.active ? (over ? 'To pay' : 'So far') : 'Left the company'}</span></span>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-fg">{paidMoney(activeCompany, row)(row.total)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <section aria-label="Rules" className="ws-section">
              {rules.length ? (
                <ul className="divide-y divide-line">
                  {rules.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setRule(r)} className={`${ROW} active:bg-surface-2 lg:hover:bg-surface-2/60`}>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm text-fg"><span className="font-medium">{nameOf(r.user_id)}</span> gets {ruleText(activeCompany, r)}</span>
                          {(r.starts_on > workToday() || r.ends_on) && <span className="block text-xs text-fg-3">{r.starts_on > workToday() ? `From ${dayText(r.starts_on, { day: 'numeric', month: 'long' })}` : `Until ${dayText(r.ends_on, { day: 'numeric', month: 'long' })}`}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState scene="people" title="No rules now" description="Without a rule only extras and advances are counted." action={add} />}
            </section>
          )}
          <p className="flex items-center gap-2 text-xs text-fg-3"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Only you see this page. Each person sees their own pay and nobody else’s.</p>
        </>
      )}
      {adding && <RuleForm path={path} people={staff} onClose={() => setAdding(false)} onSaved={saved} />}
      {rule && <RuleEdit path={path} rule={rule} who={nameOf(rule.user_id)} onClose={() => setRule(null)} onSaved={saved} />}
      {open && !wrong && <PersonPay path={path} row={open} month={month} over={over} waiting={waiting[open.user_id] || 0} onClose={() => setPerson(null)} reload={reload} />}
    </div>
  );
}

function Mine({ path, month, now, onMonth }) {
  const { activeCompany } = useAuth();
  const [data, setData] = useState(null);
  const load = useCallback(async () => {
    const { data: mine } = await API.get(`${path}/mine`, { params: { month } });
    return () => setData(mine);
  }, [path, month]);
  const { loading, failed, reload } = useLoad(load, AREAS);
  if (failed && !data) return <LoadFailed onRetry={reload} />;
  if (!data) return <RouteSkeleton />;
  const { pay, rules, over } = data;
  const wrong = data.month !== month || loading;
  return (
    <div className="w-full max-w-3xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Pay" description="What you earned, and how it was worked out." />
      <section aria-label="Your month" className="ws-section">
        <div className="border-b border-line p-4 sm:p-5"><MonthSwitch month={month} now={now} onMonth={onMonth} /></div>
        <div className="p-4 sm:p-5">
          {wrong ? <SkeletonBody rows={3} /> : !pay?.lines.length ? <p className="text-sm text-fg-3">Nothing for this month{over ? '' : ' yet'}.</p> : (
            <>
              <p className="ws-big tabular-nums text-fg">{paidMoney(activeCompany, pay)(pay.total)}</p>
              <p className={`mt-1 text-sm ${pay.paid ? 'text-ok' : 'text-fg-3'}`}>{pay.paid ? paidOn(pay.paid) : over ? 'Not marked as paid yet' : 'So far this month'}</p>
              <div className="mt-4 border-t border-line"><PayLines row={pay} /></div>
            </>
          )}
        </div>
      </section>
      {rules.length > 0 && (
        <section aria-labelledby="my-rules" className="ws-section">
          <h2 id="my-rules" className="ws-h px-4 py-4 sm:px-5">How you are paid</h2>
          <ul className="divide-y divide-line border-t border-line">{rules.map((r) => <li key={r.id} className="px-4 py-3 text-sm text-fg-2 sm:px-5">You get {ruleText(activeCompany, r)}{r.starts_on > workToday() && `, from ${dayText(r.starts_on, { day: 'numeric', month: 'long' })}`}</li>)}</ul>
        </section>
      )}
      <p className="flex items-center gap-2 text-xs text-fg-3"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Only you and the owner see this.</p>
    </div>
  );
}
