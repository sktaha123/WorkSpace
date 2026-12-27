import { currencyOf } from '../../utils/work';
import { useAuth } from '../../context/AuthContext';
import Segmented from '../ui/Segmented';

const LABEL = 'text-xs font-medium text-fg-2';
const YESNO = [{ value: true, label: 'Yes' }, { value: false, label: 'No' }];

/** The company's own details of a task. `value` is { fieldId: answer }. */
export default function DetailFields({ id, value, onChange }) {
  const { activeCompany } = useAuth();
  const set = (field, answer) => onChange({ ...value, [field.id]: answer });
  return (activeCompany.task_fields || []).map((field) => {
    const own = `${id}-${field.id}`;
    const props = { id: own, value: value[field.id] ?? '', onChange: (e) => set(field, e.target.value), className: 'ws-input' };
    const label = <>{field.name}{field.type === 'MONEY' && ` (${currencyOf(activeCompany)})`} {field.required && <span className="font-normal text-fg-3">(before it is sent)</span>}</>;
    // An answer from before the choices changed stays there to choose.
    const options = field.type === 'CHOICE' ? [...new Set([...field.options, value[field.id]].filter(Boolean))] : [];
    return (
      <div key={field.id} className="space-y-1.5">
        {field.type === 'YESNO' ? <p className={LABEL}>{label}</p> : <label htmlFor={own} className={`block ${LABEL}`}>{label}</label>}
        {field.type === 'CHOICE' ? (
          <select {...props}><option value="">Choose...</option>{options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
        ) : field.type === 'YESNO' ? <Segmented label={field.name} options={YESNO} value={value[field.id] ?? null} onChange={(answer) => set(field, answer)} />
          : field.type === 'DATE' ? <input type="date" {...props} />
            : field.type === 'TEXT' ? <input maxLength={300} autoComplete="off" {...props} />
              : <input type="number" inputMode="decimal" step="any" {...props} />}
      </div>
    );
  });
}
