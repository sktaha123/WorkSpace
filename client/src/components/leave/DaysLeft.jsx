import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import Avatar from '../ui/Avatar';
import { dayCount, leaveName, worthShowing } from '../../utils/leave';

const FIRST = 5;
const COLUMNS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4'];
const lastDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** The signed-in person's own balance. */
export function MyDaysLeft({ types, year }) {
  const shown = worthShowing(types);
  if (!shown.length) return null;
  const waiting = shown.filter((t) => t.waiting > 0).map((t) => `${dayCount(t.waiting)} of ${leaveName(t.type).toLowerCase()} leave`);
  return (
    <section className="ws-section px-4 sm:px-5" aria-labelledby="days-left">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="days-left" className="text-sm font-semibold text-fg">Your days left</h2>
        <p className="text-xs text-fg-3">Until {lastDay(year.end)}</p>
      </div>
      <dl className={`mt-4 grid gap-3 ${COLUMNS[shown.length]}`}>
        {shown.map((t) => (
          <div key={t.type}>
            <dt className="text-xs text-fg-3">{leaveName(t.type)}</dt>
            <dd className={`mt-1 flex flex-wrap items-baseline gap-x-1.5 text-xs ${t.left < 0 ? 'text-bad' : 'text-fg-3'}`}>
              <span className={`font-display text-3xl font-medium tabular-nums ${t.left < 0 ? '' : 'text-fg'}`}>{Math.max(0, t.left)}</span>
              of {t.limit}{t.left < 0 && `, ${-t.left} over`}
            </dd>
          </div>
        ))}
      </dl>
      {waiting.length > 0 && <p className="mt-4 text-xs text-fg-3">Not counted yet: {waiting.join(', ')}, waiting for an answer.</p>}
    </section>
  );
}

/** The people whose leave the signed-in person decides on. `onEdit`: an Owner can change one person's numbers. */
export function TeamDaysLeft({ people, onEdit }) {
  const [all, setAll] = useState(false);
  if (!people.length) return null;
  const shown = all ? people : people.slice(0, FIRST);
  const content = (person) => {
    const types = worthShowing(person.types);
    return (
      <>
        <Avatar name={person.name} src={person.avatar_url} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-fg">{person.name}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-fg-3">
            {types.length === 0 && 'No limit'}
            {types.map((t) => (
              <span key={t.type} className={t.left < 0 ? 'text-bad' : ''}>
                {leaveName(t.type)} <span className={`font-mono ${t.left < 0 ? '' : 'text-fg-2'}`}>{Math.max(0, t.left)}</span> of <span className="font-mono">{t.limit}</span>{t.left < 0 && `, ${-t.left} over`}
              </span>
            ))}
          </span>
        </span>
        {onEdit && <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />}
      </>
    );
  };
  return (
    <section className="ws-section overflow-hidden" aria-labelledby="team-days-left">
      <h2 id="team-days-left" className="border-b border-line px-4 py-3 text-sm font-semibold text-fg sm:px-5">Days left</h2>
      <ul className="divide-y divide-line">
        {shown.map((person) => (
          <li key={person.id}>
            {onEdit
              ? <button type="button" onClick={() => onEdit(person)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5">{content(person)}</button>
              : <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{content(person)}</div>}
          </li>
        ))}
      </ul>
      {people.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="w-full border-t border-line px-4 py-3 text-left text-sm font-medium text-fg-2 hover:text-fg sm:px-5">
          {all ? 'Show fewer' : `Show ${people.length - FIRST} more`}
        </button>
      )}
    </section>
  );
}
