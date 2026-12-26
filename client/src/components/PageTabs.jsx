import { useEffect, useRef } from 'react';

/** The parts of one page, one open at a time (hooks/useView.js). A count says how much waits inside. */
export default function PageTabs({ views, view, onChange, label = 'Show' }) {
  const row = useRef(null);
  // The open one is always in sight, also when a link opened it.
  useEffect(() => {
    const open = row.current?.querySelector('[aria-pressed="true"]');
    if (open) row.current.scrollTo({ left: open.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - open.offsetWidth) / 2, behavior: 'smooth' });
  }, [view, views.length]);

  if (views.length < 2) return null;
  return (
    <div ref={row} role="group" aria-label={label} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {views.map(({ value, label: name, count }) => (
        <button
          key={value} type="button" aria-pressed={view === value} onClick={() => onChange(value)}
          className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors lg:min-h-8 ${view === value ? 'bg-fg text-canvas' : 'bg-surface-3 text-fg-2 hover:text-fg'}`}
        >
          {name}{count > 0 && <span className="ml-1.5 tabular-nums opacity-70">{count}</span>}
        </button>
      ))}
    </div>
  );
}
