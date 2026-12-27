import { REPEATS } from '../../utils/okr';

const LABEL = 'mb-1.5 block text-sm font-medium text-fg-2';

/** When a goal runs: again and again, or once until a day. value: { repeats, start_date, end_date } */
export default function TimeFields({ value, onChange }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="obj-repeats" className={LABEL}>When?</label>
        <select id="obj-repeats" className="ws-input w-full" value={value.repeats} onChange={set('repeats')}>
          {Object.entries(REPEATS).map(([id, r]) => <option key={id} value={id}>{r.every}</option>)}
          <option value="">Once, until a date</option>
        </select>
        {value.repeats && <p className="mt-1.5 text-xs text-fg-3">It starts again from zero each {REPEATS[value.repeats].one === '3 months' ? 'three months' : REPEATS[value.repeats].one}. What you reached before is kept.</p>}
      </div>
      {!value.repeats && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="obj-start" className={LABEL}>From</label>
            <input id="obj-start" type="date" required className="ws-input w-full" value={value.start_date} onChange={set('start_date')} />
          </div>
          <div>
            <label htmlFor="obj-end" className={LABEL}>Until</label>
            <input id="obj-end" type="date" required min={value.start_date} className="ws-input w-full" value={value.end_date} onChange={set('end_date')} />
          </div>
        </div>
      )}
    </div>
  );
}
