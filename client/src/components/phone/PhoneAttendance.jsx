import { ChevronLeft, ChevronRight } from 'lucide-react';
import Avatar from '../ui/Avatar';
import { Spinner } from '../Brand';

/**
 * Attendance on a phone: a month calendar to pick a day, then the people for that day. The desktop
 * month sheet is too wide to read here. `rows` holds only the people this account may see. On an earlier day,
 * someone who may correct a person's attendance can mark a day they forgot, and take that mark back.
 */
export default function PhoneAttendance({ month, days, rows, present, today, selected, isThisMonth, seesOthers, userId, dateKey, longDate, nameOf, onSelect, onShift, search, canAdd, canCorrect, addedLog, correcting, busy, onAdd, onRemove }) {
  const lead = (days[0].getDay() + 6) % 7; // weeks start on Monday
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const inOn = (key) => rows.filter(([id]) => present.has(`${id}|${key}`)).length;
  const people = [...rows].sort(([a], [b]) => Number(present.has(`${b}|${selected}`)) - Number(present.has(`${a}|${selected}`)));
  const daysIn = (id) => days.filter((day) => present.has(`${id}|${dateKey(day)}`)).length;

  return (
    <div className="space-y-6">
      <section aria-label="Choose a day">
        <div className="-mx-3 flex items-center justify-between">
          <button type="button" onClick={() => onShift(-1)} className="flex h-11 w-11 items-center justify-center text-fg-2 active:opacity-50" aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
          <h2 className="text-sm font-semibold text-fg">{new Date(month.y, month.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" onClick={() => onShift(1)} disabled={isThisMonth} className="flex h-11 w-11 items-center justify-center text-fg-2 active:opacity-50 disabled:opacity-30" aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-7 text-center text-2xs text-fg-3" aria-hidden="true">
          {weekdays.map((name, i) => <span key={i} className="py-1">{name}</span>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day, i) => {
            const key = dateKey(day);
            const count = inOn(key);
            const share = rows.length ? (count / rows.length) * 100 : 0;
            const future = key > today;
            return (
              <button
                key={key}
                type="button"
                disabled={future}
                aria-pressed={key === selected}
                aria-label={`${longDate(key)}${future ? '' : seesOthers ? `, ${count} of ${rows.length} present` : count ? ', present' : ', not marked'}`}
                onClick={() => onSelect(key)}
                style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                className={`flex h-11 flex-col items-center justify-center gap-1.5 rounded-lg disabled:opacity-35 ${key === selected ? 'bg-surface-3' : ''}`}
              >
                <span className={`font-mono text-sm leading-none ${key === today ? 'font-medium text-accent-text' : 'text-fg'}`}>{day.getDate()}</span>
                <span className="block h-1 w-6 overflow-hidden rounded-[2px] bg-surface-2">
                  <span className="block h-full bg-ok" style={{ width: `${share}%` }} />
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-fg-3">{seesOthers ? 'The green line is how many were in that day.' : 'A green line is a day you marked present.'}</p>
      </section>

      <section className="ws-section" aria-label={longDate(selected)}>
        <h2 className="px-4 pb-3 text-sm font-semibold text-fg sm:px-5">{selected === today ? 'Today' : longDate(selected)}</h2>
        {seesOthers && <div className="px-4 pb-3 sm:px-5">{search}</div>}
        <ul className="divide-y divide-line border-y border-line">
          {people.map(([id, person]) => {
            const here = present.has(`${id}|${selected}`);
            const total = daysIn(id);
            const added = here && addedLog(id);
            return (
              <li key={id} className="flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5">
                <Avatar name={nameOf(person)} src={person.avatar_url} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{nameOf(person)}{id === userId && <span className="text-fg-3"> (you)</span>}</span>
                  <span className="block text-xs text-fg-3">{total} {total === 1 ? 'day' : 'days'} this month</span>
                  {added && <span className="block text-xs text-fg-3">Added by hand</span>}
                </span>
                {canAdd(id) ? (
                  <button type="button" onClick={() => onAdd(id)} disabled={busy} className="ws-btn-secondary shrink-0" aria-label={`Mark ${nameOf(person)} present`}>
                    {correcting === id && <Spinner className="w-4" />} Mark present
                  </button>
                ) : (
                  <span className={`flex items-center gap-1.5 text-xs ${here ? 'text-ok' : 'text-fg-3'}`}>
                    <span className={`h-2 w-2 rounded-full ${here ? 'bg-ok' : 'border border-line-strong'}`} aria-hidden="true" />{here ? 'Present' : 'Not marked'}
                  </span>
                )}
                {added && canCorrect(id) && (
                  <button type="button" onClick={() => onRemove(added)} disabled={busy} className="ws-btn-secondary shrink-0" aria-label={`Remove the mark for ${nameOf(person)}`}>
                    {correcting === id && <Spinner className="w-4" />} Remove
                  </button>
                )}
              </li>
            );
          })}
          {people.length === 0 && <li className="px-4 py-8 text-center text-sm text-fg-3">No one matches that name.</li>}
        </ul>
      </section>
    </div>
  );
}
