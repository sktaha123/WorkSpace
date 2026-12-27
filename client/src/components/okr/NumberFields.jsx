import { useEffect, useState } from 'react';
import { okrApi } from '../../services/okrApi';
import { useAuth } from '../../context/AuthContext';
import { currencyOf } from '../../utils/work';
import { SOURCES, formatValue } from '../../utils/okr';
import Segmented from '../ui/Segmented';
import { typeOf } from './goalForm';

const LABEL = 'mb-1.5 block text-sm font-medium text-fg-2';
const KINDS = [{ value: 'REACH', label: 'Reach a number' }, { value: 'KEEP', label: 'Keep a level' }, { value: 'FINISH', label: 'Finish something' }];
const EXAMPLES = { REACH: 'Sales, new customers or finished jobs.', KEEP: 'Always on time, few complaints, happy customers.', FINISH: 'Open the second branch, launch the website.' };
const FROM = {
  REACH: [['ENTRIES'], ['TASKS_DONE'], ['SALES'], ['CHECKIN', 'Somebody types the total', 'For a number you read somewhere else, such as followers.']],
  KEEP: [['ON_TIME'], ['FIRST_TIME'], ['HAPPY'], ['COMPLAINTS'], ['CHECKIN', 'Somebody types it', 'For a number you read somewhere else, such as a rating.']],
  FINISH: [['WORK'], ['CHECKIN', 'Somebody marks it as done', 'It is done or it is not.']],
};
const WAIT = 400;

/** What the last 30 days would have given, so that nobody has to guess a target. `about`: { level, department_id, owner_id } */
function LastDays({ companyId, value, about }) {
  const [found, setFound] = useState(undefined);
  const { source, task_word: word } = value;
  const { level, department_id: department, owner_id: owner } = about;
  useEffect(() => {
    let cancelled = false;
    setFound(undefined);
    if (level === 'DEPARTMENT' && !department) return undefined;
    const timer = setTimeout(() => {
      okrApi.lastDays(companyId, { source, level, department_id: department || undefined, owner_id: owner || undefined, task_word: word || undefined })
        .then((r) => { if (!cancelled) setFound(r.value); }).catch(() => {});
    }, WAIT);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [companyId, source, word, level, department, owner]);
  if (found === undefined) return null;
  return <p className="text-xs text-fg-3">{found === null ? 'Nothing to count in the last 30 days yet.' : `The last 30 days: ${formatValue({ type: SOURCES[source].percent ? 'PERCENT' : 'NUMERIC', unit: value.unit }, found)}.`}</p>;
}

/**
 * What a goal is measured by: the kind, where the number comes from, and how much. Used for a new goal and for a number
 * of one. `locked`: it exists, so what it counts stays as it is. `fresh`: also asks what is there already.
 */
export default function NumberFields({ value, onChange, companyId, about, locked = false, fresh = false }) {
  const { kind, source, aim } = value;
  const { activeCompany } = useAuth();
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const choose = (next, nextKind = kind) => onChange({
    ...value, kind: nextKind, source: next, aim: nextKind !== 'KEEP' ? 'REACH' : SOURCES[next].most ? 'AT_MOST' : 'AT_LEAST',
    target_value: SOURCES[next].usual ?? '', unit: SOURCES[next].money ? currencyOf(activeCompany) : next === source ? value.unit : '',
  });
  const options = FROM[kind];
  const [, , own] = options.find(([id]) => id === source) || [];
  const rule = SOURCES[source];
  const percent = typeOf(value) === 'PERCENT';
  const typed = source === 'CHECKIN';
  const free = source === 'ENTRIES' || typed; // it has a unit of its own

  return (
    <div className="space-y-4">
      {!locked && (
        <>
          <div>
            <p className={LABEL}>What kind of goal is it?</p>
            <Segmented label="Kind of goal" options={KINDS} value={kind} onChange={(next) => choose(FROM[next][0][0], next)} className="max-sm:flex max-sm:[&>button]:px-2" />
            <p className="mt-1.5 text-xs text-fg-3">{EXAMPLES[kind]}</p>
          </div>
          <div>
            <label htmlFor="num-source" className={LABEL}>{kind === 'FINISH' ? 'When is it done?' : 'Where does the number come from?'}</label>
            <select id="num-source" className="ws-input w-full" value={source} onChange={(e) => choose(e.target.value)}>
              {options.map(([id, label]) => <option key={id} value={id}>{label || SOURCES[id].label}</option>)}
            </select>
            <p className="mt-1.5 text-xs text-fg-3">{own || rule.text}</p>
          </div>
        </>
      )}

      {kind !== 'FINISH' && (
        <div className={`grid gap-3 ${free ? 'grid-cols-[minmax(0,1fr)_6rem]' : ''}`}>
          {kind === 'KEEP' && typed && !locked && (
            <div className="col-span-2">
              <label htmlFor="num-aim" className={LABEL}>Which way is good?</label>
              <select id="num-aim" className="ws-input w-full" value={aim} onChange={set('aim')}>
                <option value="AT_LEAST">It should be at least</option>
                <option value="AT_MOST">It should be at most</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="num-target" className={LABEL}>{aim === 'REACH' ? 'How much?' : aim === 'AT_LEAST' ? 'At least' : 'At most'}{percent && !free ? ' (%)' : ''}{rule.money ? ` (${value.unit})` : ''}</label>
            <input id="num-target" type="number" inputMode="decimal" step="any" min="0" max={percent ? 100 : undefined} required className="ws-input w-full" placeholder={source === 'ENTRIES' ? '300000' : ''} value={value.target_value} onChange={set('target_value')} />
          </div>
          {free && (
            <div>
              <label htmlFor="num-unit" className={LABEL}>Of what?</label>
              <input id="num-unit" className="ws-input w-full" maxLength={20} placeholder="₹" list="num-units" value={value.unit} onChange={set('unit')} disabled={locked && percent} />
              <datalist id="num-units"><option value="₹" /><option value="customers" /><option value="visits" /><option value="orders" /></datalist>
            </div>
          )}
          {aim === 'REACH' && typed && (
            <div className="col-span-2">
              <label htmlFor="num-start" className={LABEL}>Where is it when you start?</label>
              <input id="num-start" type="number" inputMode="decimal" step="any" className="ws-input w-full" placeholder="0" value={value.start_value} onChange={set('start_value')} />
            </div>
          )}
          {source === 'ENTRIES' && fresh && (
            <div className="col-span-2">
              <label htmlFor="num-sofar" className={LABEL}>How much is there already? (optional)</label>
              <input id="num-sofar" type="number" inputMode="decimal" step="any" min="0" className="ws-input w-full" placeholder="0" value={value.so_far} onChange={set('so_far')} />
            </div>
          )}
        </div>
      )}
      {rule.word && (
        <div>
          <label htmlFor="num-word" className={LABEL}>Only tasks with this word (optional)</label>
          <input id="num-word" className="ws-input w-full" maxLength={40} placeholder="Site visit" value={value.task_word} onChange={set('task_word')} />
        </div>
      )}
      {rule.counted && about && <LastDays companyId={companyId} value={value} about={about} />}
    </div>
  );
}
