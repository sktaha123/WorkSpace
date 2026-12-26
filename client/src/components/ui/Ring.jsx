const SIZE = 100;

/**
 * Parts of a whole as a ring. parts: [{ key, value, color }] with `color` a CSS colour; `total` when they do not fill it.
 * today: 0..100, a deep red mark at the share of time that has passed. The middle holds the children.
 */
export default function Ring({ parts, total, today = null, width = 9, className = 'h-36 w-36', label, children }) {
  const r = (SIZE - width) / 2 - 2;
  const round = 2 * Math.PI * r;
  const shown = parts.filter((p) => p.value > 0);
  const whole = total ?? shown.reduce((sum, p) => sum + p.value, 0);
  const gap = shown.length > 1 ? 2.5 : 0;
  const starts = shown.map((_, i) => shown.slice(0, i).reduce((sum, p) => sum + p.value, 0));
  return (
    <div className={`relative shrink-0 ${className}`} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block h-full w-full -rotate-90" aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" strokeWidth={width} className="stroke-surface-3" />
        {whole > 0 && shown.map((p, i) => (
          <circle
            key={p.key} cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke={p.color} strokeWidth={width}
            strokeDasharray={`${Math.max(1.5, (p.value / whole) * round - gap)} ${round}`} strokeDashoffset={-(starts[i] / whole) * round}
            className="transition-[stroke-dasharray,stroke-dashoffset] duration-300 ease-ws"
          />
        ))}
        {today !== null && (
          <line
            x1={SIZE / 2 + r - width / 2 - 2} x2={SIZE / 2 + r + width / 2 + 2} y1={SIZE / 2} y2={SIZE / 2}
            transform={`rotate(${today * 3.6} ${SIZE / 2} ${SIZE / 2})`} strokeWidth="2.5" className="stroke-accent-text"
          />
        )}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</span>
    </div>
  );
}
