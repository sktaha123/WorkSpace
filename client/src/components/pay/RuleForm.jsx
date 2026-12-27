import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import useServices from '../../hooks/useServices';
import { workToday } from '../../utils/days';
import { exampleOf, monthBy, monthText, PAID_FOR, PAID_GROUPS, ruleText } from '../../utils/pay';
import { currencyOf, money } from '../../utils/work';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import Segmented from '../ui/Segmented';
import PieceLines, { EMPTY_LINE } from './PieceLines';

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

const PERIODS = [{ value: 'DAY', label: 'In a day' }, { value: 'MONTH', label: 'In a month' }];
const EMPTY = { serviceId: '', goalId: '', word: '', ownPart: false, amount: '', item: '', over: '', per: 'MONTH', lines: [EMPTY_LINE] };
const filled = (lines) => lines.filter((l) => l.item.trim() || l.amount !== '');

const bodyOf = (form, choice) => {
  const { kind, about } = choice;
  return {
    userId: form.userId || null, kind, about: about === 'ALL' && form.serviceId ? 'SERVICE' : about, amount: form.amount, from: form.from,
    serviceId: form.serviceId || undefined, keyResultId: about === 'GOAL' ? form.goalId : undefined, taskWord: form.word, ownPart: form.ownPart,
    item: choice.item || form.item, over: form.over, per: choice.per || form.per, lines: choice.id === 'PIECES' ? filled(form.lines) : undefined,
  };
};

/** All the ways to pay, as tags in groups. Once one is chosen, only that one with a way back. */
function PaidFor({ value, onChange }) {
  const [open, setOpen] = useState(!value);
  const choice = PAID_FOR.find((p) => p.id === value);
  if (!open && choice) {
    return (
      <div className="space-y-1.5">
        <p className={LABEL}>What are they paid for?</p>
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border-2 border-fg py-1 pl-4 pr-1.5">
          <span className="min-w-0 text-sm font-medium text-fg">{choice.name}</span>
          <button type="button" onClick={() => setOpen(true)} className="min-h-10 shrink-0 rounded-lg px-3 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg">Change</button>
        </div>
        {(choice.hint || choice.counted) && <p className="text-xs text-fg-3">{choice.hint || 'How many is written down in the Daily count. People write their own, and you or a manager check it.'}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-4" role="group" aria-label="What are they paid for?">
      <p className={LABEL}>What are they paid for?</p>
      {PAID_GROUPS.map((group) => (
        <div key={group.title} className="space-y-2">
          <p className="text-xs text-fg-3">{group.title}</p>
          <div className="flex flex-wrap gap-2">
            {group.choices.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === value} onClick={() => { onChange(c.id); setOpen(false); }}
                className={`min-h-11 rounded-full border px-4 py-2 text-left text-sm transition-colors lg:min-h-9 lg:py-1.5 ${c.id === value ? 'border-fg bg-fg text-surface' : 'border-line-strong text-fg hover:bg-surface-2 active:bg-surface-2'}`}>{c.name}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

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

const NOTHING = { id: '', kind: '', about: 'ALL' };
const nameOk = (body) => (body.kind !== 'ALLOWANCE' || body.taskWord.trim()) && (!['PIECE', 'OVER', 'TARGET'].includes(body.kind) || body.item.trim());

/** A new rule, filled in like a sentence. It says below what it means, in real numbers. */
export default function RuleForm({ path, people, onClose, onSaved }) {
  const { activeCompany } = useAuth();
  const { services } = useServices(activeCompany.id);
  const [goals, setGoals] = useState([]);
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...EMPTY, userId: '', paidFor: '', from: `${workToday().slice(0, 7)}-01` });
  const set = (more) => setForm((f) => ({ ...f, ...more }));
  useEffect(() => {
    let cancelled = false;
    API.get(`${path}/goals`).then(({ data }) => { if (!cancelled) setGoals(data.goals); }).catch((err) => console.error('Goals for pay:', err));
    API.get(`${path}/items`).then(({ data }) => { if (!cancelled) setItems(data.items); }).catch((err) => console.error('Names for pay:', err)); // only to choose from
    return () => { cancelled = true; };
  }, [path]);

  const choice = PAID_FOR.find((p) => p.id === form.paidFor) || NOTHING;
  const fits = goals.filter((g) => choice.id !== 'ADDED' || g.source === 'ENTRIES');
  const goal = choice.about === 'GOAL' ? fits.find((g) => g.id === form.goalId) : null;
  const service = services.find((s) => s.id === form.serviceId);
  const body = bodyOf(form, choice);
  const lines = body.lines;
  const steps = ['OVER', 'TARGET', 'FULL'].includes(body.kind);
  const isAmount = (value) => Number(value) > 0 && (body.kind !== 'PERCENT' || Number(value) <= 100);
  const ready = Boolean(choice.id) && (lines ? lines.length > 0 && lines.every((l) => l.item.trim() && isAmount(l.amount))
    : isAmount(form.amount) && nameOk(body) && (!steps || Number(form.over) > 0) && (choice.about !== 'GOAL' || Boolean(goal)));
  const ruleOf = (line) => ({
    kind: body.kind, about: body.about, amount: Number(line.amount), label: line.item?.trim() || goal?.title || service?.name, task_word: form.word.trim() || null, own_part: form.ownPart,
    over_count: Number(form.over), per: body.kind === 'FULL' ? 'MONTH' : body.per,
  });
  const rule = ruleOf(lines ? lines[0] || EMPTY_LINE : body);
  const who = people.find((p) => p.user_id === form.userId)?.name || 'Everyone';
  const staff = people.filter((p) => p.role !== 'OWNER').length;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post(`${path}/rules`, body);
      toast.success(lines?.length > 1 ? 'Rules added' : 'Rule added');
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
        <PaidFor value={form.paidFor} onChange={(paidFor) => { if (paidFor !== form.paidFor) set({ ...EMPTY, paidFor, per: paidFor === 'TARGET' ? 'DAY' : 'MONTH' }); }} />
        {choice.id === 'PIECES' && <PieceLines lines={form.lines} onChange={(next) => set({ lines: next })} items={items} amount={choice.amount} />}
        {['OVER', 'TARGET'].includes(choice.id) && (
          <div className="space-y-1.5">
            <label htmlFor="rule-item" className={LABEL}>What do they make or do?</label>
            <input id="rule-item" value={form.item} onChange={(e) => set({ item: e.target.value })} required maxLength={60} list="rule-items" placeholder="Shirt" autoComplete="off" className="ws-input" />
            <datalist id="rule-items">{items.map((i) => <option key={i.id} value={i.name} />)}</datalist>
            <p className="text-xs text-fg-3">Use the same name as in the rule for each piece.</p>
          </div>
        )}
        {steps && (
          <div className="space-y-1.5">
            <label htmlFor="rule-over" className={LABEL}>{choice.id === 'OVER' ? 'Above how many?' : choice.id === 'FULL' ? 'From how many days in a month?' : 'From how many?'}</label>
            <div className="flex items-center gap-3">
              <input id="rule-over" type="number" inputMode="decimal" min={choice.id === 'FULL' ? 1 : 0.01} max={choice.id === 'FULL' ? 31 : undefined} step={choice.id === 'FULL' ? 1 : 'any'} required value={form.over} onChange={(e) => set({ over: e.target.value })} placeholder={{ OVER: '500', TARGET: '50', FULL: '26' }[choice.id]} className="ws-input min-w-0 flex-1" />
              {choice.id !== 'FULL' && <Segmented label="Counted" options={PERIODS} value={form.per} onChange={(per) => set({ per })} />}
            </div>
          </div>
        )}
        {body.kind === 'ALLOWANCE' && (
          <div className="space-y-1.5">
            <label htmlFor="rule-name" className={LABEL}>What is it for?</label>
            <input id="rule-name" value={form.word} onChange={(e) => set({ word: e.target.value })} required maxLength={40} placeholder={choice.placeholder} autoComplete="off" className="ws-input" />
          </div>
        )}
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
        {choice.id && !lines && <div className="space-y-1.5">
          <label htmlFor="rule-amount" className={LABEL}>{body.kind === 'PERCENT' ? 'How many percent?' : `How much? (${currencyOf(activeCompany)})`}</label>
          <input id="rule-amount" type="number" inputMode="decimal" min="0.01" max={body.kind === 'PERCENT' ? 100 : undefined} step="any" required value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder={choice.amount} className="ws-input" />
        </div>}
        {choice.id && <FromField id="rule-from" value={form.from} onChange={(from) => set({ from })} />}
        {ready && (
          <div className="rounded-xl bg-surface-2 p-4" aria-live="polite">
            <p className="text-sm font-medium text-fg">{who} gets {(lines || [body]).map((l) => ruleText(activeCompany, ruleOf(l))).join(', and ')}.</p>
            <p className="mt-1 text-xs text-fg-2">{exampleOf(activeCompany, rule, { price: service && Number(service.price), goal, people: form.userId ? 1 : staff })}</p>
            {!['MONTH', 'GOAL'].includes(body.kind) && choice.id !== 'ALLOWANCE' && <LastDays path={path} body={{ ...body, from: undefined }} ready={ready} />}
          </div>
        )}
        {choice.id && <button type="submit" disabled={saving || !ready} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}{lines?.length > 1 ? `Add ${lines.length} rules` : 'Add the rule'}</button>}
      </form>
    </Modal>
  );
}
