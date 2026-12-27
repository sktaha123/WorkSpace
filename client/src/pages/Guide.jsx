import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import usePlaces from '../hooks/usePlaces';
import { findPlaces } from '../utils/places';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import SearchInput from '../components/SearchInput';

/** One thing to do. It opens where it is done, or says where to tap there. */
function Action({ action, where, number }) {
  return (
    <li>
      <Link to={action.to} state={action.state} className="flex min-h-12 items-center gap-3 px-4 py-2.5 active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2/60">
        {number && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-xs font-medium tabular-nums text-fg-2">{number}</span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-fg">{action.label}</span>
          {(where || action.how) && <span className="block text-xs text-fg-3">{[where && `In ${where}`, action.how].filter(Boolean).join('. ')}</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

function PlaceCard({ place }) {
  const { icon: Icon } = place;
  return (
    <section aria-label={place.label} className="ws-section mb-3 break-inside-avoid overflow-hidden lg:mb-4">
      <Link to={place.path} className="flex items-center gap-3.5 px-4 py-3.5 active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2/60">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-fg"><Icon className="h-[22px] w-[22px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="ws-h block">{place.label}</span>
          <span className="block text-xs text-fg-3">{place.text}</span>
        </span>
        {!place.actions.length && <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />}
      </Link>
      {place.actions.length > 0 && <ul className="divide-y divide-line border-t border-line">{place.actions.map((action) => <Action key={action.label} action={action} />)}</ul>}
    </section>
  );
}

/** "What you can do": everything this person has, by place, and a search in everyday words (docs/finding-things.md). */
export default function Guide() {
  const { groups, settings, you, all, first } = usePlaces();
  const [query, setQuery] = useState('');
  const found = findPlaces(all, query).map(({ place, action }) => (action
    ? { ...action, key: place.id + action.label, where: place.label } : { key: place.id, label: `Open ${place.label}`, how: place.text, to: place.path }));
  const sections = [...groups, { title: 'The app and you', places: [settings, you].filter(Boolean) }];

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="What you can do" description="Everything in the app and where it is. Tap a line to go there." keepDescription />
      <SearchInput value={query} onChange={setQuery} placeholder="Try holiday, salary or price" label="What do you want to do?" className="max-w-xl" inputClassName="!pl-9 min-h-12" />
      {query.trim() ? (
        <section aria-label="Found" className="ws-section max-w-3xl overflow-hidden" aria-live="polite">
          {found.length ? <ul className="divide-y divide-line">{found.map(({ key, where, ...action }) => <Action key={key} action={action} where={where} />)}</ul>
            : <EmptyState scene="people" title="Nothing found" description="Try another word. Some things are only for the owner or a manager." />}
        </section>
      ) : (
        <>
          {first.length > 0 && (
            <section aria-labelledby="first" className="ws-section max-w-3xl overflow-hidden">
              <div className="px-4 pb-2 pt-4 sm:px-5"><h2 id="first" className="ws-h">New here? Set these first</h2><p className="text-xs text-fg-3">All of it is optional, and you can change it later.</p></div>
              <ol className="divide-y divide-line border-t border-line">{first.map((action, i) => <Action key={action.to} action={action} number={i + 1} />)}</ol>
            </section>
          )}
          {sections.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h2 className="mb-2.5 text-sm text-fg-3">{group.title}</h2>
              <div className="gap-4 md:columns-2 xl:columns-3">{group.places.map((place) => <PlaceCard key={place.id} place={place} />)}</div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
