import { ArrowDown, ArrowUp, X } from 'lucide-react';

const BUTTON = 'flex h-11 w-9 shrink-0 items-center justify-center text-fg-3 hover:text-fg disabled:opacity-30 sm:w-10';

/** Move one of a list up or down, or take it out. */
export default function RowTools({ name, first, last, onMove, onRemove, keep = false }) {
  return (
    <span className="flex shrink-0">
      <button type="button" onClick={() => onMove(-1)} disabled={first} aria-label={`Move ${name} up`} className={BUTTON}><ArrowUp className="h-4 w-4" /></button>
      <button type="button" onClick={() => onMove(1)} disabled={last} aria-label={`Move ${name} down`} className={BUTTON}><ArrowDown className="h-4 w-4" /></button>
      <button type="button" onClick={onRemove} disabled={keep} aria-label={`Remove ${name}`} className={`${BUTTON} hover:!text-bad`}><X className="h-4 w-4" /></button>
    </span>
  );
}
