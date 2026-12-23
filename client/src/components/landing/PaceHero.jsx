// The hero picture: goals on one time axis, with today running through them. It is the idea the whole
// product is built on, so it is drawn live and large instead of shown as a screenshot.
const TODAY = 57;
const GOALS = [
  { title: 'Launch the new website', owner: 'Sam Carter', pct: 64, state: 'On track', bar: 'bg-ok', text: 'text-ok' },
  { title: 'Ship the pricing page', owner: 'Noor Khan', pct: 75, state: 'On track', bar: 'bg-ok', text: 'text-ok' },
  { title: 'Win 40 paying teams', owner: 'Ravi Menon', pct: 41, state: 'At risk', bar: 'bg-warn', text: 'text-warn' },
  { title: 'Publish six customer stories', owner: 'Elena Ortiz', pct: 18, state: 'Off track', bar: 'bg-bad', text: 'text-bad' },
];
const GRID = 'lg:grid lg:grid-cols-[300px_minmax(0,1fr)_84px] lg:items-center lg:gap-x-8';

export default function PaceHero() {
  return (
    <figure className="mt-14 lg:mt-16">
      <div className={`mb-3 text-xs text-fg-3 ${GRID}`} aria-hidden="true">
        <span className="hidden lg:block" />
        <span className="relative flex h-6 items-end justify-between">
          <span>Nov</span>
          <span className="ws-lp-today-label absolute bottom-0 -translate-x-1/2 rounded bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-fg" style={{ left: `${TODAY}%` }}>Today</span>
          <span>Jan</span>
        </span>
      </div>
      <ul>
        {GOALS.map((goal, i) => (
          <li key={goal.title} className={`border-t border-line ${GRID}`}>
            <span className="flex items-baseline justify-between gap-3 pt-4 lg:block lg:py-4">
              <span className="block truncate text-[15px] text-fg lg:text-base">{goal.title}</span>
              <span className="hidden text-xs text-fg-3 lg:block">{goal.owner}</span>
              <span className={`shrink-0 text-[13px] lg:hidden ${goal.text}`}>{goal.state}</span>
            </span>
            {/* The line fills its row, so the rows join into one line down the picture. */}
            <span className="relative flex h-10 items-center self-stretch lg:h-auto">
              <span className="h-3 w-full rounded-[3px] bg-surface-2">
                <span className={`ws-lp-bar block h-full rounded-[3px] ${goal.bar}`} style={{ width: `${goal.pct}%`, animationDelay: `${350 + i * 110}ms` }} />
              </span>
              <span className="ws-lp-today absolute bottom-2 top-2 w-[3px] lg:-top-px lg:bottom-0 -translate-x-1/2 bg-accent-text" style={{ left: `${TODAY}%` }} />
            </span>
            <span className={`hidden text-sm lg:block ${goal.text}`}>{goal.state}</span>
          </li>
        ))}
      </ul>
      <figcaption className="border-t border-line pt-3 text-[13px] text-fg-3">Example goals. A bar that reaches today is keeping pace. One that stops short is behind.</figcaption>
    </figure>
  );
}
