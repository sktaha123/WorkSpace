import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import useServices from '../../hooks/useServices';
import { workToday } from '../../utils/days';
import { exampleOf, monthBy, monthText, PAID_FOR, ruleText } from '../../utils/pay';
import { currencyOf, money } from '../../utils/work';
import { Spinner } from '../Brand';
import Modal from '../Modal';

const LABEL = 'block text-xs font-medium text-fg-2';
const WAIT = 500;
const NAMES_SHOWN = 4;

/** From which day it counts. Months before this one never change. */
export function FromField({ id, value, onChange, label = 'Counts from' }) {
  const today = workToday();
  const month = today.slice(0, 7);
  const next = `${monthBy(month, 1)}-01`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="ws-input">
        {!today.endsWith('-01') && <option value={`${month}-01`}>The start of {monthText(month)}</option>}
        <option value={today}>Today</option>
        <option value={next}>The start of {monthText(next.slice(0, 7))}</option>
      </select>
      <p className="text-xs text-fg-3">Months before this one stay as they were.</p>
    </div>
  );
}

const bodyOf = (form) => {
  const { kind, about } = PAID_FOR.find((p) => p.id === form.paidFor);
  return {
    userId: form.userId || null, kind, about: about === 'ALL' && form.serviceId ? 'SERVICE' : about, amount: form.amount, from: form.from,
    serviceId: form.serviceId || undefined, keyResultId: about === 'GOAL' ? form.goalId : undefined, taskWord: form.word, ownPart: form.ownPart,
  };
};

/** What the rule would have given lately, so that nobody has to work it out. */
function LastDays({ path, body, ready }) {
  const { activeCompany } = useAuth();
  const [people, setPeople] = useState(null);
  const sent = JSON.stringify(body);
  useEffect(() => {
    let cancelled = false;
    setPeople(null);
    if (!ready) return undefined;
    const timer = setTimeout(() => {
      API.post(`${path}/rules/try`, JSON.parse(sent)).then(({ data }) => { if (!cancelled) setPeople(data.people); }).catch(() => {});
    }, WAIT);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [path, sent, ready]);
  if (!people) return null;
  if (!people.length) return <p className="mt-1 text-xs text-fg-3">The last 30 days would have given nothing yet.</p>;
  const rest = people.length - NAMES_SHOWN;
  return <p className="mt-1 text-xs text-fg-3">The last 30 days: {people.slice(0, NAMES_SHOWN).map((p) => `${p.name} ${money(activeCompany, p.amount)}`).join(', ')}{rest > 0 && ` and ${rest} more`}.</p>;
}

/** A new rule, filled in like a sentence. It says below what it means, in real numbers. */
export default function RuleForm({ path, people, onClose, onSaved }) {
  const { activeCompany } = useAuth();
  const { services } = useServices(activeCompany.id);
  const [goals, setGoals] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ userId: '', paidFor: 'MONTH', amount: '', serviceId: '', goalId: '', word: '', ownPart: false, from: `${workToday().slice(0, 7)}-01` });
  const set = (more) => setForm((f) => ({ ...f, ...more }));
  useEffect(() => {
    let cancelled = false;
    API.get(`${path}/goals`).then(({ data }) => { if (!cancelled) setGoals(data.goals); }).catch((err) => console.error('Goals for pay:', err));
    return () => { cancelled = true; };
  }, [path]);

  const choice = PAID_FOR.find((p) => p.id === form.paidFor);
  const fits = goals.filter((g) => choice.id !== 'ADDED' || g.source === 'ENTRIES');
  const goal = choice.about === 'GOAL' ? fits.find((g) => g.id === form.goalId) : null;
  const service = services.find((s) => s.id === form.serviceId);
  const body = bodyOf(form);
  const amountOk = Number(form.amount) > 0 && (body.kind !== 'PERCENT' || Number(form.amount) <= 100);
  const ready = amountOk && (choice.about !== 'GOAL' || Boolean(goal));
  const rule = { kind: body.kind, about: body.about, amount: Number(form.amount), label: goal?.title || service?.name, task_word: form.word.trim() || null, own_part: form.ownPart };
  const who = people.find((p) => p.user_id === form.userId)?.name || 'Everyone';
  const staff = people.filter((p) => p.role !== 'OWNER').length;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post(`${path}/rules`, body);
      toast.success('Rule added');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the rule. Try again.');
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Add a pay rule" variant="sheet">
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="rule-who" className={LABEL}>Who is it for?</label>
          <select id="rule-who" value={form.userId} onChange={(e) => set({ userId: e.target.value })} className="ws-input">
            <option value="">Everyone, except the owner</option>
            {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
          </select>
          {form.userId && <p className="text-xs text-fg-3">It takes the place of the same rule for everyone.</p>}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="rule-for" className={LABEL}>What are they paid for?</label>
          <select id="rule-for" value={form.paidFor} onChange={(e) => set({ paidFor: e.target.value, serviceId: '', goalId: '', word: '', ownPart: false, amount: '' })} className="ws-input">
            {PAID_FOR.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {choice.hint && <p className="text-xs text-fg-3">{choice.hint}</p>}
        </div>
        {['PERCENT', 'TASK'].includes(choice.id) && services.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="rule-service" className={LABEL}>Which work?</label>
            <select id="rule-service" value={form.serviceId} onChange={(e) => set({ serviceId: e.target.value })} className="ws-input">
              <option value="">All of it</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}, {money(activeCompany, s.price)}</option>)}
            </select>
          </div>
        )}
        {choice.id === 'TASK' && !form.serviceId && (
          <div className="space-y-1.5">
            <label htmlFor="rule-word" className={LABEL}>Only tasks with this word <span className="font-normal text-fg-3">(optional)</span></label>
            <input id="rule-word" value={form.word} onChange={(e) => set({ word: e.target.value })} maxLength={40} placeholder="Installation" autoComplete="off" className="ws-input" />
          </div>
        )}
        {choice.about === 'GOAL' && (fits.length ? (
          <div className="space-y-1.5">
            <label htmlFor="rule-goal" className={LABEL}>Which goal?</label>
            <select id="rule-goal" value={form.goalId} onChange={(e) => set({ goalId: e.target.value, ownPart: false })} required className="ws-input">
              <option value="" disabled>Choose a goal</option>
              {fits.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </div>
        ) : <p className="text-sm text-fg-3">{choice.id === 'ADDED' ? 'There is no goal yet where people add amounts.' : 'There are no goals yet.'} Make one under Goals first.</p>)}
        {choice.id === 'GOAL' && goal?.split && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-fg">Only their own part has to be reached</span><span className="block text-xs text-fg-3">For a goal that is split between people.</span></span>
            <input type="checkbox" checked={form.ownPart} onChange={(e) => set({ ownPart: e.target.checked })} className="h-5 w-5 shrink-0 accent-accent" />
          </label>
        )}
        <div className="space-y-1.5">
          <label htmlFor="rule-amount" className={LABEL}>{body.kind === 'PERCENT' ? 'How many percent?' : `How much? (${currencyOf(activeCompany)})`}</label>
          <input id="rule-amount" type="number" inputMode="decimal" min="0.01" max={body.kind === 'PERCENT' ? 100 : undefined} step="any" required value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder={choice.amount} className="ws-input" />
        </div>
        <FromField id="rule-from" value={form.from} onChange={(from) => set({ from })} />
        {ready && (
          <div className="rounded-xl bg-surface-2 p-4" aria-live="polite">
            <p className="text-sm font-medium text-fg">{who} gets {ruleText(activeCompany, rule)}.</p>
            <p className="mt-1 text-xs text-fg-2">{exampleOf(activeCompany, rule, { price: service && Number(service.price), goal, people: form.userId ? 1 : staff })}</p>
            {['DAY', 'PERCENT', 'TASK'].includes(body.kind) && <LastDays path={path} body={{ ...body, from: undefined }} ready={ready} />}
          </div>
        )}
        <button type="submit" disabled={saving || !ready} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Add the rule</button>
      </form>
    </Modal>
  );
}
