// The WorkSphere mark and the two loading states built from it. Traced from the logo, so it stays
// sharp at any size and takes the surrounding text colour.
const STROKES = [
  'M128 99H194L238 186L225 244L301 132L326 182L249 321H245Z',
  'M415 99H479L369 314Q357 326 345 320L304 254L330 211L343 238Z',
];

export function Mark({ className = 'w-8', ...props }) {
  return (
    <svg viewBox="120 90 367 240" fill="currentColor" className={`aspect-[367/240] ${className}`} aria-hidden="true" {...props}>
      {STROKES.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

// Full-page and section loading: the two strokes appear one after the other, then breathe.
export function Loader({ fullScreen = false, label = 'Loading' }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`flex items-center justify-center text-slate-900 ${fullScreen ? 'fixed inset-0 bg-slate-50' : 'w-full py-10'}`}
    >
      <Mark className="ws-loader w-16" />
    </div>
  );
}

// Inline loading, for buttons and fields. Takes the button's text colour.
export function Spinner({ className = 'w-4' }) {
  return <Mark className={`ws-spinner shrink-0 ${className}`} />;
}
