import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import Avatar from '../ui/Avatar';
import Boxes from '../ui/Boxes';
import { dayCount, leaveName, worthShowing } from '../../utils/leave';

const FIRST = 20;
const COLUMNS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4'];
const lastDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** The signed-in person's own balance. */
export function MyDaysLeft({ types, year }) {
  const shown = worthShowing(types);
  if (!shown.length) return null;
  const waiting = shown.filter((t) => t.waiting > 0).map((t) => `${dayCount(t.waiting)} of ${leaveName(t.type).toLowerCase()} leave`);
  return (
    <section aria-labelledby="days-left">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="days-left" className="sr-only">Your days left</h2>
        <p className="hidden">Until {lastDay(year.end)}</p>
      </div>
      <dl className={`grid gap-3 lg:gap-4 ${shown.length === 1 ? COLUMNS[1] : `grid-cols-2 ${shown.length > 2 ? 'lg:grid-cols-3' : ''}`} ${shown.length === 3 ? 'max-lg:[&>*:first-child]:col-span-2' : ''}`}>
        {shown.map((t) => (
          <div key={t.type} className="ws-section p-4 lg:p-5">
            <dt className="ws-h">{leaveName(t.type)}</dt>
            <dd className={`mb-4 mt-5 flex flex-wrap items-baseline gap-x-2 text-base ${t.left < 0 ? 'text-bad' : 'text-fg-3'}`}>
              <span className="ws-big">{Math.max(0, t.left)}</span>
              {t.left < 0 ? `days left, ${-t.left} over` : 'days left'}
            </dd>
            <dd><Boxes left={Math.max(0, t.left)} limit={t.limit} label={`${Math.max(0, t.left)} of ${t.limit} days left`} /></dd>
          </div>
        ))}
      </dl>
      {waiting.length > 0 && <p className="mt-4 text-xs text-fg-3">Not counted yet: {waiting.join(', ')}, waiting for an answer.</p>}
    </section>
  );
}

/** The people whose leave the signed-in person decides on. `onEdit`: whoever sets the days can change one person's numbers, when they sent `own`. */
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
                {leaveName(t.type)} <span className={`tabular-nums ${t.left < 0 ? '' : 'text-fg-2'}`}>{Math.max(0, t.left)}</span> of <span className="tabular-nums">{t.limit}</span>{t.left < 0 && `, ${-t.left} over`}
              </span>
            ))}
          </span>
        </span>
        {onEdit && person.own && <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />}
      </>
    );
  };
  return (
    <section className="ws-section overflow-hidden" aria-labelledby="team-days-left">
      <h2 id="team-days-left" className="ws-h px-4 pb-1.5 pt-4 sm:px-5">Team</h2>
      <ul className="divide-y divide-line">
        {shown.map((person) => (
          <li key={person.id}>
            {onEdit && person.own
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
