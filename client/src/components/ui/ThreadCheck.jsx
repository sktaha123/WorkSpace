/** The tick shown when something worked, drawn as a thread that runs in and ties itself into a tick. */
export default function ThreadCheck({ className = 'h-6 w-9' }) {
  return (
    <svg viewBox="0 0 36 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d="M1.5 15c3.5-4.5 6-3.5 8 -1.5l5.5 5.5c1 1 2 1 3-.2L33 4.5" pathLength="1" strokeWidth="2.6" className="ws-check" />
    </svg>
  );
}
