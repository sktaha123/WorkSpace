import { Link } from 'react-router-dom';
import ProgressBar from '../okr/ProgressBar';
import { todayAmounts } from '../../utils/okr';

const NAME = 'block truncate text-base font-medium text-fg';

/**
 * What today asks for, next to what came in (docs/goals.md). `targets` is the list of todayTargets in homeData.js, or
 * the goals of the day page. With `onAdd`, a number this person adds to has its button here.
 */
export default function TodayTargets({ targets, onAdd, title = "Today's target" }) {
  if (!targets.length) return null;
  return (
    <section aria-labelledby="today-target" className="ws-section pb-1">
      <h2 id="today-target" className="ws-h px-4 pt-4 sm:px-5 lg:pt-5">{title}</h2>
      <ul className="divide-y divide-line">
        {targets.map(({ key, title: name, to, keyResult, today, people = [] }) => {
          const { done, target, reached, share } = todayAmounts(keyResult, today);
          return (
            <li key={key} className="px-4 py-3.5 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {to ? <Link to={to} className={`${NAME} hover:underline active:opacity-60`}>{name}</Link> : <span className={NAME}>{name}</span>}
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-fg-3"><span className="ws-big break-words text-fg">{done}</span> of {target}</p>
                </div>
                {onAdd && keyResult.canAdd && <button type="button" onClick={() => onAdd(keyResult)} aria-label={`Add to ${name}`} className="ws-btn-primary shrink-0">Add</button>}
              </div>
              <div className="mt-3"><ProgressBar value={share} tone={reached ? 'bg-ok' : 'bg-fg-2'} label={`${name} today`} /></div>
              {reached && <p className="mt-2 text-xs text-ok">Reached for today</p>}
              {people.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {people.map((p) => {
                    const part = todayAmounts(keyResult, p);
                    return (
                      <li key={p.person?.id || part.target} className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-fg-2">{p.person?.name || 'Someone who left'}</span>
                        <span className="shrink-0 text-fg-3"><span className={part.reached ? 'text-ok' : 'text-fg'}>{part.done}</span> of {part.target}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
