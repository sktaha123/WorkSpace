import { addDays } from '../../utils/days';
import { dayKey } from '../home/homeData';

/** Most work is for today or tomorrow: one tap in place of the calendar. Tap again to take the date off. */
export default function DueDay({ value, onChange }) {
  const today = dayKey(new Date());
  return (
    <div className="flex gap-2" role="group" aria-label="Quick due date">
      {[['Today', today], ['Tomorrow', addDays(today, 1)]].map(([label, day]) => (
        <button
          key={label} type="button" aria-pressed={value === day} onClick={() => onChange(value === day ? '' : day)}
          className={`min-h-10 flex-1 rounded-lg border px-3 text-sm ${value === day ? 'border-accent font-medium text-accent' : 'border-line-strong text-fg-2 hover:text-fg'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
