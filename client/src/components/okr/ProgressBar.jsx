import { healthMeta } from '../../utils/okr';

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));

/**
 * The pace bar, Goalstrand's one visual signature: progress (health colour) against the share of the
 * goal's working days that is gone (the "today" mark). value and elapsed are 0..100.
 */
export default function ProgressBar({ value = 0, elapsed = null, health = null, label = 'Progress', thin = false, tone = null }) {
  const pct = clamp(value);
  const hasToday = elapsed !== null && elapsed !== undefined;
  return (
    <div
      className={`relative w-full rounded-[2px] bg-surface-3 ${thin ? 'h-1.5' : 'h-2.5'}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={hasToday ? `${Math.round(pct)}% done, ${Math.round(clamp(elapsed))}% of the time passed` : undefined}
    >
      <div className={`ws-fill h-full rounded-[2px] transition-[width] duration-300 ease-ws ${tone || (health ? healthMeta(health).bar : 'bg-fg-2')}`} style={{ width: `${pct}%` }} />
      {hasToday && (
        <span
          className="ws-today absolute -bottom-1 -top-1 w-0.5 bg-fg ring-1 ring-surface"
          style={{ left: `calc(${clamp(elapsed)}% - 1px)` }}
          title={`Today: ${Math.round(clamp(elapsed))}% of the time has passed`}
        />
      )}
    </div>
  );
}
