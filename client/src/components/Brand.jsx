import { useId } from 'react';
import { BAR, GOAL, HEIGHT, RINGS, STRAND, THREADS } from './brandPaths';

// The Goalstrand logo, its icon, and the two loading states built from the icon. The letters take the
// surrounding text colour; the thread colours are --ws-thread-a and --ws-thread-b in index.css.

/** The full logo. Set its height with a class. Use `large` from about 40px tall. */
export function Logo({ className = 'h-5', large = false }) {
  const id = useId();
  const t = THREADS[large ? 'large' : 'small'];
  return (
    <svg viewBox={`0 0 ${t.width} ${HEIGHT}`} fill="none" className={`w-auto max-w-full shrink-0 overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1={t.end - 3} x2={t.width}>
          <stop stopColor="currentColor" />
          <stop offset="0.14" className="ws-thread-a" />
          <stop offset="1" className="ws-thread-b" />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={STRAND} /></clipPath>
      </defs>
      <path fill="currentColor" d={GOAL} />
      <path clipPath={`url(#${id}c)`} stroke="currentColor" strokeWidth={t.cutWidth} d={t.cuts} />
      <path stroke={`url(#${id}g)`} strokeWidth={t.tailWidth} d={t.tail} />
    </svg>
  );
}

/** The icon on its own: a G wound from three threads. */
export function Mark({ className = 'w-8', ...props }) {
  const id = useId();
  return (
    <svg viewBox="3 3 142 142" fill="none" strokeWidth="9.8" className={`aspect-square ${className}`} aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="74" x2="144">
          <stop className="ws-thread-a" />
          <stop offset="1" className="ws-thread-b" />
        </linearGradient>
      </defs>
      {RINGS.map((d) => <path key={d} d={d} pathLength="1" stroke="currentColor" />)}
      <path d={BAR} pathLength="1" stroke={`url(#${id})`} strokeWidth="10.2" />
    </svg>
  );
}

// Full-page and section loading: the threads wind themselves into the G, then unwind.
export function Loader({ fullScreen = false, label = 'Loading' }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`flex items-center justify-center text-fg ${fullScreen ? 'fixed inset-0 bg-surface-2' : 'w-full py-10'}`}
    >
      <div className="relative w-14">
        <Mark className="w-full opacity-15" />
        <Mark className="ws-loader absolute inset-0 w-full" />
      </div>
    </div>
  );
}

// Inline loading, for buttons and fields: one thread drawing a G. Takes the button's text colour.
const G = 'M18.6 5.6A9 9 0 1 0 21 12.4H13';
export function Spinner({ className = 'w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className={`ws-spinner aspect-square shrink-0 ${className}`} aria-hidden="true">
      <path d={G} opacity="0.25" />
      <path d={G} pathLength="1" className="ws-spinner-thread" />
    </svg>
  );
}
