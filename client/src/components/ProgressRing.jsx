import { useEffect, useState } from 'react';

const RADIUS = 20;
const LENGTH = 2 * Math.PI * RADIUS;

/** Small circular progress with the number inside. Fills in after the first paint. */
export default function ProgressRing({ value = 0, label = 'Progress' }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <circle cx="24" cy="24" r={RADIUS} className="fill-none stroke-slate-200" strokeWidth="4" />
      <circle
        cx="24" cy="24" r={RADIUS}
        className="fill-none stroke-slate-900"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={LENGTH}
        strokeDashoffset={drawn ? LENGTH * (1 - pct / 100) : LENGTH}
        opacity={pct > 0 ? 1 : 0}
        transform="rotate(-90 24 24)"
        style={{ transition: 'stroke-dashoffset 1s var(--ease-ws)' }}
      />
      <text x="24" y="24" textAnchor="middle" dominantBaseline="central" className="fill-slate-900 font-mono text-[11px]">{Math.round(pct)}%</text>
    </svg>
  );
}
