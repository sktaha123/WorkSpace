import { useId } from 'react';

/** A setting with a switch, in the phone menu. Without `onToggle` it only says something. */
export default function SwitchRow({ label, hint, on = false, busy = false, onToggle, children }) {
  const id = useId();
  return (
    <li className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
      <span className="min-w-0">
        <span id={id} className="block text-sm text-fg">{label}</span>
        <span className="block text-xs text-fg-3">{hint}</span>
        {children}
      </span>
      {onToggle && (
        <button type="button" role="switch" aria-checked={on} aria-labelledby={id} disabled={busy} onClick={onToggle} className={`h-7 w-12 shrink-0 rounded-full p-1 transition-colors disabled:opacity-60 ${on ? 'bg-inverse' : 'bg-surface-3'}`}>
          <span className={`block h-5 w-5 rounded-full transition-transform ${on ? 'translate-x-5 bg-inverse-fg' : 'bg-white'}`} />
        </button>
      )}
    </li>
  );
}
