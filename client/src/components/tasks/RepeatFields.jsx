import { WEEKDAYS, firstWeekdays } from '../../utils/repeat';

/**
 * How often a task repeats: not at all (null), on chosen weekdays or once a month. `day` is the due date the first
 * choice starts from. `required` leaves out "Does not repeat".
 */
export default function RepeatFields({ id, value, onChange, day, required = false }) {
  const choose = (frequency) => {
    if (!frequency) return onChange(null);
    return onChange(frequency === 'WEEK' ? { frequency, weekdays: firstWeekdays(day) } : { frequency });
  };
  const toggle = (number) => {
    const days = value.weekdays.includes(number) ? value.weekdays.filter((d) => d !== number) : [...value.weekdays, number].sort();
    if (days.length) onChange({ ...value, weekdays: days });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor={id} className="text-xs font-medium text-fg-2">Repeats</label>
        <select id={id} value={value?.frequency || ''} onChange={(e) => choose(e.target.value)} className="ws-input">
          {!required && <option value="">Does not repeat</option>}
          <option value="WEEK">Every week, on chosen days</option>
          <option value="MONTH">Every month</option>
        </select>
      </div>
      {value?.frequency === 'WEEK' && (
        <div role="group" aria-label="Days of the week" className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((name, i) => {
            const on = value.weekdays.includes(i + 1);
            return (
              <button
                key={name} type="button" aria-pressed={on} aria-label={name} onClick={() => toggle(i + 1)}
                className={`h-11 rounded-lg text-xs font-medium transition-colors lg:h-9 ${on ? 'bg-fg text-canvas' : 'bg-surface-2 text-fg-3 hover:text-fg'}`}
              >
                {name.slice(0, 3)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
