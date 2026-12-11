import React from 'react';
import { healthMeta } from '../../utils/okr';

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));

/**
 * value: 0..100 (already clamped by the database for the bar). elapsed: optional 0..100 marker for the
 * share of the cycle that has passed. health picks the colour.
 */
export default function ProgressBar({ value = 0, elapsed = null, health = null, label = 'Progress', thin = false }) {
  const pct = clamp(value);
  return (
    <div
      className={`relative w-full rounded-full bg-slate-100 ${thin ? 'h-1.5' : 'h-2.5'}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className={`h-full rounded-full transition-all duration-500 ${healthMeta(health).bar}`} style={{ width: `${pct}%` }} />
      {elapsed !== null && elapsed !== undefined && (
        <span
          className="absolute -top-1 -bottom-1 w-0.5 rounded bg-slate-900/60"
          style={{ left: `calc(${clamp(elapsed)}% - 1px)` }}
          title={`${Math.round(clamp(elapsed))}% of the cycle has passed`}
        />
      )}
    </div>
  );
}
