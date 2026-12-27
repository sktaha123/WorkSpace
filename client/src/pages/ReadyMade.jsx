import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import useLoad from '../hooks/useLoad';
import useSetup from '../hooks/useSetup';
import useUnsaved from '../hooks/useUnsaved';
import { okrApi, errorMessage } from '../services/okrApi';
import { BUSINESSES } from '../utils/levels';
import { kitOf, READY_BUSINESSES } from '../utils/readyBusinesses';
import { currencyOf } from '../utils/work';
import { REPEATS, SOURCES, running } from '../utils/okr';
import AccessRestricted from '../components/AccessRestricted';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import { Spinner } from '../components/Brand';
import { SkeletonBody } from '../components/SkeletonLoader';

const CHOICES = BUSINESSES.filter((b) => READY_BUSINESSES[b.id]);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** One ready-made goal: its name and amount can be changed right here. A goal is in when it has an amount and is ticked. */
function GoalRow({ goal, onChange }) {
  const { measure } = goal;
  const id = `goal-${goal.key}`;
  const amount = measure.aim === 'AT_LEAST' ? 'At least' : measure.aim === 'AT_MOST' ? 'At most' : 'Reach';
  return (
    <li className="flex gap-3 px-4 py-4 sm:px-5">
      <input type="checkbox" id={id} checked={goal.on} onChange={() => onChange({ on: !goal.on })} aria-label={`Use ${goal.title}`} className="mt-3 h-5 w-5 shrink-0 accent-accent" />
      <div className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          <input aria-label="Name of the goal" maxLength={200} value={goal.title} onChange={(e) => onChange({ title: e.target.value })} className={`ws-input w-full !font-medium ${goal.on ? '' : 'opacity-60'}`} />
          <p className="mt-1.5 text-xs text-fg-3">{REPEATS[goal.repeats].every}. {SOURCES[measure.source].text}{measure.task_word && ` Only tasks with "${measure.task_word}" in the name.`}</p>
        </div>
        <label className="mt-2 flex shrink-0 items-center justify-end gap-2 text-xs text-fg-3 sm:mt-0">
          {amount}
          <input
            type="number" inputMode="decimal" min="0" step="any" max={measure.type === 'PERCENT' ? 100 : undefined} aria-label={`Amount for ${goal.title}`} placeholder="Amount"
            value={goal.target} onChange={(e) => onChange({ target: e.target.value, on: e.target.value !== '' })} className="ws-input !w-32 text-right"
          />
          <span className="w-20 truncate">{measure.type === 'PERCENT' ? '%' : measure.unit || (measure.source === 'TASKS_DONE' ? 'tasks' : '')}</span>
        </label>
      </div>
    </li>
  );
}

/** Something to do or sell. The price is the company's own, so it is in as soon as there is one. */
function PriceRow({ service, currency, onChange }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <input type="checkbox" checked={service.on} onChange={() => onChange({ on: !service.on })} aria-label={`Use ${service.name}`} className="h-5 w-5 shrink-0 accent-accent" />
      <span className="min-w-0 flex-1 break-words text-sm font-medium text-fg">{service.name}</span>
      <span className="text-sm text-fg-3">{currency}</span>
      <input type="number" inputMode="decimal" min="0" step="any" aria-label={`Price of ${service.name}`} placeholder="Price" value={service.price} onChange={(e) => onChange({ price: e.target.value, on: e.target.value !== '' })} className="ws-input !w-28 text-right" />
    </li>
  );
}

function ListRow({ list, on, onToggle }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <input type="checkbox" checked={on} onChange={onToggle} aria-label={`Use ${list.name}`} className="mt-0.5 h-5 w-5 shrink-0 accent-accent" />
      <details className="group min-w-0 flex-1">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0"><span className="block text-sm font-medium text-fg">{list.name}</span><span className="block text-xs text-fg-3">{count(list.steps.length, 'step')}</span></span>
          <ChevronDown className="h-4 w-4 shrink-0 text-fg-3 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-fg-2">{list.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </details>
    </li>
  );
}

/** Ready-made goals and checklists for one kind of business. Choose, change, and start. */
export default function ReadyMade() {
  const { activeCompany, updateActiveCompany } = useAuth();
  const { isOwner, mayAll } = usePermissions();
  const has = useFeatures();
  const navigate = useNavigate();
  const location = useLocation();
  const { save } = useSetup();
  const companyId = activeCompany?.id;
  const first = Boolean(location.state?.first); // the company was made a moment ago
  const [source, setSource] = useState(READY_BUSINESSES[activeCompany?.business] ? activeCompany.business : ''); // a business, or the id of a template
  const [templates, setTemplates] = useState([]);
  const [taken, setTaken] = useState(null);
  const [goals, setGoals] = useState([]);
  const [services, setServices] = useState([]);
  const [off, setOff] = useState(new Set()); // checklists they do not want
  const [withStages, setWithStages] = useState(first);
  const [noFields, setNoFields] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const withGoals = has('GOALS') || isOwner; // the owner turns goals on by choosing one
  const withLists = mayAll('TASKS_GIVE');
  const withWork = mayAll('WORK_SETUP') && mayAll('PRICES_SEE');
  const allowed = mayAll('GOALS_COMPANY');

  const load = useCallback(async () => {
    if (!allowed) return null;
    const [{ objectives }, { data }, prices, own] = await Promise.all([
      okrApi.listObjectives(companyId), API.get(`/companies/${companyId}/tasks/checklists`),
      withWork ? API.get(`/companies/${companyId}/services`) : null, isOwner ? API.get(`/companies/${companyId}/templates`) : null,
    ]);
    return () => {
      setTemplates(own?.data.templates || []);
      setTaken({ goals: running(objectives).map((g) => g.title), lists: (data.checklists || []).map((l) => l.name), services: (prices?.data.services || []).map((s) => s.name) });
    };
  }, [companyId, allowed, withWork, isOwner]);
  const { failed, reload } = useLoad(load);

  const template = templates.find((t) => t.id === source);
  const kit = useMemo(() => kitOf(source, template), [source, template]);
  useEffect(() => {
    setGoals(kit.goals.map((g, key) => ({ ...g, key, on: g.measure.target_value !== undefined, target: String(g.measure.target_value ?? '') })));
    setServices(kit.services.map((s, key) => ({ ...s, key, price: String(s.price), on: s.price !== '' })));
    setOff(new Set());
    // New things on every task: ticked for a new company, and offered to one that is at work already.
    setNoFields(new Set(first ? [] : kit.taskFields.map((f) => f.name)));
  }, [kit, first]);

  const offered = useMemo(() => goals.filter((g) => kit.goals[g.key] && !taken?.goals.some((t) => same(t, kit.goals[g.key].title))), [goals, taken, kit]);
  const lists = kit.checklists.filter((l) => !taken?.lists.some((t) => same(t, l.name)));
  const prices = withWork ? services.filter((s) => !taken?.services.some((t) => same(t, s.name))) : [];
  const stages = withWork && !activeCompany?.stages ? kit.stages : null; // its own steps are never replaced
  const fields = withWork ? kit.taskFields.filter((f) => !(activeCompany?.task_fields || []).some((t) => same(t.name, f.name))) : [];
  const chosenPrices = prices.filter((s) => s.on);
  const chosenFields = fields.filter((f) => !noFields.has(f.name));
  const chosen = withGoals ? offered.filter((g) => g.on) : [];
  const chosenLists = withLists ? lists.filter((l) => !off.has(l.name)) : [];
  const incomplete = chosen.find((g) => g.target === '' || !g.title.trim() || (g.measure.aim === 'REACH' && !(Number(g.target) > 0)));
  const freePrice = chosenPrices.find((s) => s.price === '');
  useUnsaved(!busy && goals.some((g) => g.target !== String(kit.goals[g.key]?.measure.target_value ?? '')));

  if (!allowed) return <AccessRestricted message="Whoever sets the goals of the company chooses these." />;

  const change = (key) => (next) => setGoals((all) => all.map((g) => (g.key === key ? { ...g, ...next } : g)));
  const toggle = (set, change_) => (name) => { const next = new Set(set); if (next.has(name)) next.delete(name); else next.add(name); change_(next); };
  const toggleList = toggle(off, setOff);

  const start = async () => {
    setBusy(true);
    try {
      // The goals screen has to be there before the first goal is. Only the owner may change what the company uses.
      if (isOwner) {
        const extras = activeCompany.extra_features || [];
        const setup = { ...(!template && activeCompany.business !== source && { business: source }), ...(chosen.length && !has('GOALS') && { extraFeatures: [...extras, 'GOALS'] }) };
        if (Object.keys(setup).length && !(await save(setup))) { setBusy(false); return; }
      }
      const done = await okrApi.start(companyId, {
        goals: chosen.map((g) => ({ title: g.title, level: 'COMPANY', repeats: g.repeats, measure: { ...g.measure, target_value: Number(g.target) } })),
        checklists: chosenLists.map(({ name, steps }) => ({ name, steps })),
        services: chosenPrices.map(({ name, price }) => ({ name, price })),
        ...(stages && withStages && { stages }),
        taskFields: chosenFields,
        // A price means something only with its currency. One that has prices keeps its own.
        ...(template && chosenPrices.length > 0 && !taken.services.length && { currency: kit.currency }),
      });
      updateActiveCompany((company) => ({ ...company, ...done.company }));
      toast.success(`Added ${[done.goals && count(done.goals, 'goal'), done.checklists && count(done.checklists, 'checklist'), done.services && count(done.services, 'price'), done.stages && 'work steps', done.fields && count(done.fields, 'task detail')].filter(Boolean).join(', ').replace(/, ([^,]+)$/, ' and $1') || 'nothing new'}`);
      navigate(chosen.length && !first ? '/okrs' : '/dashboard');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not set this up. Try again.'));
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-3xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="A ready-made start" keepDescription
        description="Goals, checklists and prices that fit your work. Keep what you want and change the rest now or later."
        actions={first && <Link to="/dashboard" className="ws-btn-secondary">Start empty</Link>}
      />
      <section className="ws-section p-4 sm:p-5">
        <label htmlFor="business" className="mb-1.5 block text-sm font-medium text-fg-2">Start with</label>
        <select id="business" value={source} onChange={(e) => setSource(e.target.value)} className="ws-input w-full">
          {!source && <option value="">Choose your business</option>}
          {templates.length > 0 && <optgroup label="Your own templates">{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
          <optgroup label="Ready-made">{CHOICES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>
        </select>
        {isOwner && !first && <Link to="/work-setup?show=template" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg">Save how this company works as a template</Link>}
      </section>

      {failed ? <LoadFailed onRetry={reload} /> : !taken ? <SkeletonBody /> : source && (
        <>
          {withGoals && kit.goals.length > 0 && (
            <section aria-labelledby="ready-goals" className="ws-section">
              <h2 id="ready-goals" className="ws-h px-4 pt-4 sm:px-5 sm:pt-5">Goals</h2>
              <p className="px-4 pb-1 pt-1 text-sm text-fg-3 sm:px-5">{offered.length ? 'Type an amount and the goal is chosen. A small one that you reach is a good start.' : 'You have all of these already.'}</p>
              <ul className="divide-y divide-line">{offered.map((g) => <GoalRow key={g.key} goal={g} onChange={change(g.key)} />)}</ul>
            </section>
          )}
          {withLists && kit.checklists.length > 0 && (
            <section aria-labelledby="ready-lists" className="ws-section">
              <h2 id="ready-lists" className="ws-h px-4 pt-4 sm:px-5 sm:pt-5">Checklists</h2>
              <p className="px-4 pb-1 pt-1 text-sm text-fg-3 sm:px-5">{lists.length ? 'Put one on a task, and the person ticks the steps while they work.' : 'You have all of these already.'}</p>
              <ul className="divide-y divide-line">{lists.map((l) => <ListRow key={l.name} list={l} on={!off.has(l.name)} onToggle={() => toggleList(l.name)} />)}</ul>
            </section>
          )}
          {prices.length > 0 && (
            <section aria-labelledby="ready-prices" className="ws-section">
              <h2 id="ready-prices" className="ws-h px-4 pt-4 sm:px-5 sm:pt-5">Price list</h2>
              <p className="px-4 pb-1 pt-1 text-sm text-fg-3 sm:px-5">Type your price and it is on the list. Then choose it on a task.</p>
              <ul className="divide-y divide-line">{prices.map((s) => <PriceRow key={s.key} service={s} currency={template && !taken.services.length ? kit.currency : currencyOf(activeCompany)} onChange={(next) => setServices((all) => all.map((o) => (o.key === s.key ? { ...o, ...next } : o)))} />)}</ul>
            </section>
          )}
          {(stages || fields.length > 0) && (
            <section aria-labelledby="ready-work" className="ws-section">
              <h2 id="ready-work" className="ws-h px-4 pt-4 sm:px-5 sm:pt-5">On every task</h2>
              <ul className="divide-y divide-line">
                {stages && (
                  <li><label className="flex cursor-pointer items-start gap-3 px-4 py-3.5 sm:px-5">
                    <input type="checkbox" checked={withStages} onChange={() => setWithStages(!withStages)} className="mt-0.5 h-5 w-5 shrink-0 accent-accent" />
                    <span className="min-w-0"><span className="block text-sm font-medium text-fg">Work steps of your own</span><span className="block text-xs leading-5 text-fg-3">{stages.map((s) => s.name).join(', then ')}</span></span>
                  </label></li>
                )}
                {fields.map((f) => (
                  <li key={f.name}><label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 sm:px-5">
                    <input type="checkbox" checked={!noFields.has(f.name)} onChange={() => toggle(noFields, setNoFields)(f.name)} className="h-5 w-5 shrink-0 accent-accent" />
                    <span className="min-w-0"><span className="block text-sm font-medium text-fg">{f.name}</span><span className="block text-xs text-fg-3">{f.type === 'CHOICE' ? f.options.join(' or ') : 'To fill in on a task'}</span></span>
                  </label></li>
                ))}
              </ul>
            </section>
          )}
          <div className="space-y-3">
            {incomplete && <p role="status" className="text-sm text-fg-2">{incomplete.title.trim() ? `Type an amount for "${incomplete.title}", or untick it.` : 'Every chosen goal needs a name.'}</p>}
            {!incomplete && freePrice && <p role="status" className="text-sm text-fg-2">Type a price for “{freePrice.name}”, or untick it.</p>}
            <button type="button" onClick={start} disabled={busy || Boolean(incomplete || freePrice) || !(chosen.length + chosenLists.length + chosenPrices.length + chosenFields.length + (stages && withStages ? 1 : 0))} className="ws-btn-primary max-lg:min-h-12 max-lg:w-full">
              {busy ? <Spinner className="w-5" /> : 'Add what I chose'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
