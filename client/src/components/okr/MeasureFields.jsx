import Segmented from '../ui/Segmented';

const LABEL = 'mb-1.5 block text-sm font-medium text-fg-2';
const KINDS = [{ value: 'NUMERIC', label: 'Number' }, { value: 'PERCENT', label: 'Percent' }, { value: 'BINARY', label: 'Done or not' }];
const HINTS = { BINARY: 'It is 0% until somebody marks it as done.', LATER: 'The goal stays at 0% until you add a way to measure it.' };

/** How a goal is measured: the kind, then from where to where. value: { type, start_value, target_value, unit }. `later`: it may wait. */
export default function MeasureFields({ value, onChange, later = false, locked = false }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const percent = value.type === 'PERCENT';
  const limits = percent ? { min: 0, max: 100 } : {};
  return (
    <div className="space-y-3">
      {!locked && (
        <Segmented
          label="How it is measured" options={later ? [...KINDS, { value: 'LATER', label: 'Later' }] : KINDS} value={value.type}
          onChange={(type) => onChange({ ...value, type })} className="max-sm:flex max-sm:[&>button]:flex-1 max-sm:[&>button]:px-1.5"
        />
      )}
      {HINTS[value.type] ? !locked && <p className="text-xs text-fg-3">{HINTS[value.type]}</p> : (
        <div className={`grid gap-3 ${percent ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <div>
            <label htmlFor="kr-start" className={LABEL}>Now{percent ? ' (%)' : ''}</label>
            <input id="kr-start" type="number" inputMode="decimal" step="any" className="ws-input w-full" required {...limits} value={value.start_value ?? ''} onChange={set('start_value')} />
          </div>
          <div>
            <label htmlFor="kr-target" className={LABEL}>Target{percent ? ' (%)' : ''}</label>
            <input id="kr-target" type="number" inputMode="decimal" step="any" className="ws-input w-full" required {...limits} value={value.target_value ?? ''} onChange={set('target_value')} />
          </div>
          {!percent && (
            <div>
              <label htmlFor="kr-unit" className={LABEL}>Unit</label>
              <input id="kr-unit" className="ws-input w-full" maxLength={20} placeholder="₹" value={value.unit || ''} onChange={set('unit')} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** What the server needs to know about the measure. */
export const measureBody = ({ type, start_value, target_value, unit }) => ({
  ...(type === 'BINARY' ? {} : { start_value: Number(start_value), target_value: Number(target_value) }),
  ...(type === 'NUMERIC' ? { unit: unit || '' } : {}),
});
