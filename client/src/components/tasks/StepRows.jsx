import { Check } from 'lucide-react';
import { tickedAt } from './taskMeta';

/** Steps to read, with when each was ticked. For whoever checks the work. */
export default function StepRows({ steps }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {steps.map((step) => {
        const done = step.status === 'COMPLETED';
        return (
          <li key={step.id} className="flex min-h-11 items-center gap-3 py-2 text-sm">
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${done ? 'border-ok text-ok' : 'border-line-strong'}`}>
              {done && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
            </span>
            <span className={`min-w-0 flex-1 break-words ${done ? 'text-fg' : 'text-fg-2'}`}>{step.title}</span>
            <span className={`shrink-0 text-xs ${done ? 'tabular-nums text-fg-3' : 'text-warn'}`}>{done ? tickedAt(step) : 'Not done'}</span>
          </li>
        );
      })}
    </ul>
  );
}
