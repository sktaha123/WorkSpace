import { useEffect, useRef, useState } from 'react';

const PAD = { top: 12, right: 8, bottom: 26, left: 34 };

/** A round number at or above the largest value, so the grid lines read cleanly. */
const niceMax = (value) => {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 8, 10].map((m) => m * power).find((m) => m >= value);
};
const number = (row, series) => Number(row[series.key]) || 0;

/** A column with a rounded end away from the zero line. `h` below 0 hangs down. */
const column = (x, w, zero, h) => {
  const r = Math.min(w / 2, Math.abs(h), 3);
  const end = zero - h;
  const s = h > 0 ? 1 : -1;
  return `M${x},${zero}V${end + s * r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end + s * r}V${zero}Z`;
};

/**
 * Counts per day (or month), one column each, because nothing happens between two days.
 * data: [{ label, ...values }]. up: the columns. mark: a line across each column to compare with. down: hangs below zero.
 * Each is { key, label, color }. Hover, touch or use the arrow keys to read a day.
 */
export default function ColumnChart({ data, up, mark, down, height = 240 }) {
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const series = [up, mark, down];
  const max = niceMax(Math.max(0, ...data.map((d) => Math.max(number(d, up), number(d, mark)))));
  const low = Math.max(0, ...data.map((d) => number(d, down)));
  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const unit = innerH / (max + low);
  const zero = PAD.top + max * unit;
  const slot = innerW / Math.max(1, data.length);
  const wide = Math.max(2, Math.min(22, slot - 3));
  const middle = (i) => PAD.left + slot * (i + 0.5);
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 58))));
  const active = hover !== null && hover < data.length ? hover : null;

  const move = (event) => {
    const rect = box.current.getBoundingClientRect();
    setHover(Math.max(0, Math.min(data.length - 1, Math.floor((event.clientX - rect.left - PAD.left) / slot))));
  };
  const onKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    setHover((h) => Math.max(0, Math.min(data.length - 1, (h ?? data.length) + step)));
  };

  return (
    <div
      ref={box}
      className="relative w-full touch-pan-y outline-offset-4"
      onPointerMove={move}
      onPointerDown={move}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      tabIndex={0}
      role="img"
      aria-label={series.map((s) => `${s.label}: ${data.reduce((sum, d) => sum + number(d, s), 0)}`).join(', ')}
    >
      <svg width={width} height={height} className="block max-w-full">
        {active !== null && <rect x={middle(active) - slot / 2} y={PAD.top} width={slot} height={innerH} className="fill-surface-2" />}
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={zero - v * unit} y2={zero - v * unit} className={v ? 'stroke-line' : 'stroke-line-strong'} />
            <text x={PAD.left - 8} y={zero - v * unit} textAnchor="end" dominantBaseline="central" className="fill-fg-3 text-2xs">{Math.round(v)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = middle(i) - wide / 2;
          return (
            <g key={d.label}>
              {number(d, up) > 0 && <path d={column(x, wide, zero, number(d, up) * unit)} fill={up.color} className="ws-grow" />}
              {number(d, down) > 0 && <path d={column(x, wide, zero + 2, -number(d, down) * unit + 2)} fill={down.color} className="animate-fade-in" />}
              {number(d, mark) > 0 && <line x1={x - 1} x2={x + wide + 1} y1={zero - number(d, mark) * unit} y2={zero - number(d, mark) * unit} stroke={mark.color} strokeWidth="2" strokeLinecap="round" />}
              {i % every === 0 && <text x={middle(i)} y={height - 6} textAnchor="middle" className="fill-fg-3 text-2xs">{d.label}</text>}
            </g>
          );
        })}
      </svg>

      {active !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[130px] rounded-xl border border-line-strong bg-surface-2 px-3 py-2 shadow-pop"
          style={middle(active) > width / 2 ? { right: width - middle(active) + slot / 2 + 8 } : { left: middle(active) + slot / 2 + 8 }}
        >
          <p className="text-2xs text-fg-3">{data[active].label}</p>
          {series.map((s) => (
            <p key={s.key} className="mt-1 flex items-center gap-2 text-xs text-fg-2">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} />
              {s.label}
              <span className="ml-auto font-semibold tabular-nums text-fg">{number(data[active], s)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
