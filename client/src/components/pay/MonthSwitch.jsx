import { ChevronLeft, ChevronRight } from 'lucide-react';
import { monthBy, MONTHS_BACK, monthText } from '../../utils/pay';

/** The month on the screen, and the ones beside it. */
export default function MonthSwitch({ month, now, onMonth }) {
  const button = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg disabled:opacity-30';
  return (
    <div className="flex items-center justify-between gap-2 sm:justify-start">
      <button type="button" onClick={() => onMonth(monthBy(month, -1))} disabled={month <= monthBy(now, -MONTHS_BACK)} aria-label="The month before" className={button}><ChevronLeft className="h-5 w-5" /></button>
      <p className="min-w-36 text-center text-base font-medium text-fg" aria-live="polite">{monthText(month)}</p>
      <button type="button" onClick={() => onMonth(monthBy(month, 1))} disabled={month >= now} aria-label="The month after" className={button}><ChevronRight className="h-5 w-5" /></button>
    </div>
  );
}
