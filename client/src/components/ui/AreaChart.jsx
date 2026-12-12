import { useEffect, useId, useRef, useState } from 'react';

const PAD = { top: 12, right: 8, bottom: 26, left: 34 };

/** A round number at or above the largest value, so the grid lines read cleanly. */
const niceMax = (value) => {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 8, 10].map((m) => m * power).find((m) => m >= value);
};

// A smooth line that never overshoots between two points (control points stay level with them).
const smooth = (points) => points.reduce((d, [x, y], i) => {
  if (i === 0) return `M${x},${y}`;
  const [px, py] = points[i - 1];
  const mid = (px + x) / 2;
  return `${d} C${mid},${py} ${mid},${y} ${x},${y}`;
}, '');

/**
 * data: [{ label, ...values }]. series: [{ key, label, color }] with the first one filled.
 * Hover or focus and use the arrow keys to read a day.
 */
export default function AreaChart({ data, series, height = 240 }) {
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState(null);
  const gradient = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0))));
  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2);
  const y = (v) => PAD.top + innerH - (v / max) * innerH;
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 70))));
  const active = hover !== null && hover < data.length ? hover : null;

  const move = (event) => {
    const rect = box.current.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - PAD.left) / innerW;
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(ratio * (data.length - 1)))));
  };

  const onKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    setHover((h) => Math.max(0, Math.min(data.length - 1, (h ?? data.length - 1) + step)));
  };

  return (
    <div
      ref={box}
      className="relative w-full touch-pan-y outline-offset-4"
      onPointerMove={move}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      tabIndex={0}
      role="img"
      aria-label={series.map((s) => `${s.label}: ${data.reduce((sum, d) => sum + (Number(d[s.key]) || 0), 0)}`).join(', ')}
    >
      <svg width={width} height={height} className="block max-w-full">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={series[0].color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={series[0].color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(max * t)} y2={y(max * t)} className="stroke-line" />
            <text x={PAD.left - 8} y={y(max * t)} textAnchor="end" dominantBaseline="central" className="fill-fg-3 text-[11px]">{Math.round(max * t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % every === 0 ? (
          <text key={d.label} x={x(i)} y={height - 6} textAnchor="middle" className="fill-fg-3 text-[11px]">{d.label}</text>
        ) : null))}

        {series.map((s, index) => {
          const points = data.map((d, i) => [x(i), y(Number(d[s.key]) || 0)]);
          const line = smooth(points);
          return (
            <g key={s.key}>
              {index === 0 && data.length > 1 && (
                <path d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${gradient})`} className="animate-fade-in" />
              )}
              <path d={line} fill="none" stroke={s.color} strokeWidth={index === 0 ? 2.25 : 1.5} strokeLinecap="round" pathLength="1" className="ws-draw" />
              {data.length === 1 && <circle cx={points[0][0]} cy={points[0][1]} r="3.5" fill={s.color} />}
            </g>
          );
        })}

        {active !== null && (
          <g>
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-line-strong" />
            {series.map((s) => (
              <circle key={s.key} cx={x(active)} cy={y(Number(data[active][s.key]) || 0)} r="4" fill={s.color} className="stroke-surface" strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>

      {active !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[130px] rounded-xl border border-line-strong bg-surface-2 px-3 py-2 shadow-pop"
          style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
        >
          <p className="text-[11px] text-fg-3">{data[active].label}</p>
          {series.map((s) => (
            <p key={s.key} className="mt-1 flex items-center gap-2 text-xs text-fg-2">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
              <span className="ml-auto font-semibold tabular-nums text-fg">{Number(data[active][s.key]) || 0}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
