import { useEffect, useRef, useState } from 'react';
import Segmented from '../ui/Segmented';
import { weekdayIndex } from '../../utils/report';

const KEY = 'ws_report_chart';
const KINDS = [
  { value: 'bars', label: 'Bars' }, { value: 'line', label: 'Line' },
  { value: 'calendar', label: 'Calendar' }, { value: 'list', label: 'List' },
];
const savedKind = () => { try { const kind = localStorage.getItem(KEY); return KINDS.some((k) => k.value === kind) ? kind : 'bars'; } catch { return 'bars'; } };
const HEIGHT = 190;
const FOOT = 24; // room for the dates

const FINISHED = 'var(--ws-ok)';
const NEW = 'var(--ws-fg-3)';
const BACK = 'var(--ws-bad)';

function useWidth() {
  const box = useRef(null);
  const [width, setWidth] = useState(340);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  return [box, width];
}

/** The last date, and evenly spaced ones before it. */
function Dates({ points, middle, width }) {
  const last = points.length - 1;
  const step = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(width / 60))));
  const shown = points.map((_, i) => i).filter((i) => (last - i) % step === 0);
  return shown.map((i) => (
    <text key={i} x={Math.max(0, Math.min(width, middle(i)))} y={HEIGHT - 4} textAnchor={points.length > 7 && i === last ? 'end' : middle(i) < 18 ? 'start' : 'middle'} className="fill-fg-3 text-2xs">{points[i].label}</text>
  ));
}

function Bars({ points, active, width }) {
  const slot = width / points.length;
  const wide = Math.max(3, Math.min(24, slot * 0.64));
  const top = 22;
  const floor = HEIGHT - FOOT - 12;
  const max = Math.max(1, ...points.map((p) => p.completed));
  const best = points.findIndex((p) => p.completed === max);
  const middle = (i) => slot * (i + 0.5);
  return (
    <>
      {points.map((p, i) => {
        const h = p.completed ? Math.max(wide, (p.completed / max) * (floor - top)) : 0;
        return (
          <g key={p.key} className={`transition-opacity duration-150 ${active !== null && active !== i ? 'opacity-40' : ''}`}>
            <rect x={middle(i) - wide / 2} y={top} width={wide} height={floor - top} rx={wide / 2} className="fill-surface-3 opacity-60" />
            {h > 0 && <rect x={middle(i) - wide / 2} y={floor - h} width={wide} height={h} rx={wide / 2} fill={FINISHED} className="ws-grow" />}
            {p.rejected > 0 && <circle cx={middle(i)} cy={floor + 8} r="2.5" fill={BACK} />}
          </g>
        );
      })}
      {active === null && points[best]?.completed > 0 && <text x={Math.max(8, Math.min(width - 8, middle(best)))} y={top - 8} textAnchor="middle" className="fill-fg-2 text-xs font-semibold">{max}</text>}
      <Dates points={points} middle={middle} width={width} />
    </>
  );
}

/** Added up day by day: a gap that grows means more work comes in than gets finished. */
function Line({ points, active, width }) {
  const top = 22;
  const floor = HEIGHT - FOOT - 8;
  const side = 8;
  const max = Math.max(1, ...points.map((p) => Math.max(p.doneSoFar, p.newSoFar)));
  const middle = (i) => side + ((width - side * 2) * i) / Math.max(1, points.length - 1);
  const y = (value) => floor - (value / max) * (floor - top);
  const path = (key) => points.map((p, i) => `${i ? 'L' : 'M'}${middle(i)},${y(p[key])}`).join('');
  const end = active ?? points.length - 1;
  return (
    <g className="animate-fade-in">
      <line x1="0" x2={width} y1={floor} y2={floor} className="stroke-line-strong" />
      <path d={`${path('doneSoFar')}L${middle(points.length - 1)},${floor}L${middle(0)},${floor}Z`} fill={FINISHED} opacity="0.12" />
      <path d={path('newSoFar')} fill="none" stroke={NEW} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <path d={path('doneSoFar')} fill="none" stroke={FINISHED} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {active !== null && <line x1={middle(end)} x2={middle(end)} y1={top - 6} y2={floor} className="stroke-line-strong" />}
      <circle cx={middle(end)} cy={y(points[end].newSoFar)} r="4" fill={NEW} className="stroke-canvas" strokeWidth="2" />
      <circle cx={middle(end)} cy={y(points[end].doneSoFar)} r="5" fill={FINISHED} className="stroke-canvas" strokeWidth="2" />
      <Dates points={points} middle={middle} width={width} />
    </g>
  );
}

const shade = (value, max) => {
  if (!value) return 'bg-surface-3/60 text-fg-3';
  if (value === max) return 'bg-ok text-inverse-fg';
  return value > max / 2 ? 'bg-ok/45 text-fg' : 'bg-ok/20 text-fg';
};

/** A square per day under its weekday, or a tile per week or month. Stronger green is more finished. */
function Calendar({ points, unit, active, onPick }) {
  const max = Math.max(0, ...points.map((p) => p.completed));
  const days = unit === 'day';
  return (
    <div className={`mx-auto grid max-w-md gap-1.5 ${days ? 'grid-cols-7' : 'grid-cols-4'}`}>
      {days && ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name, i) => <span key={i} className="pb-0.5 text-center text-2xs text-fg-3" aria-hidden="true">{name}</span>)}
      {points.map((p, i) => (
        <button
          key={p.key} type="button" aria-pressed={active === i} onClick={(e) => onPick(active === i && e.nativeEvent.pointerType !== 'mouse' ? null : i)} onPointerEnter={(e) => e.pointerType === 'mouse' && onPick(i)}
          aria-label={`${p.name}: ${p.completed} finished, ${p.created} new, ${p.rejected} sent back`}
          style={days && i === 0 ? { gridColumnStart: weekdayIndex(p.day) + 1 } : undefined}
          className={`relative h-10 rounded-lg text-xs font-medium tabular-nums transition-shadow ${shade(p.completed, max)} ${active === i ? 'ring-2 ring-fg ring-offset-2 ring-offset-canvas' : ''}`}
        >
          {days ? Number(p.day.slice(8)) : p.label}
          {p.rejected > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-bad ring-1 ring-canvas" />}
        </button>
      ))}
    </div>
  );
}

function List({ points }) {
  const rows = points.filter((p) => p.completed || p.created || p.rejected).reverse();
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-fg-3">
          <th className="pb-2 text-left font-normal">When</th>
          {['Finished', 'New', 'Sent back'].map((name) => <th key={name} className="w-[4.5rem] pb-2 text-right font-normal">{name}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-line border-t border-line">
        {rows.map((p) => (
          <tr key={p.key}>
            <td className="py-2.5 text-fg">{p.name}</td>
            {[p.completed, p.created, p.rejected].map((n, i) => <td key={i} className={`py-2.5 text-right tabular-nums ${n === 0 ? 'text-fg-3' : i === 0 ? 'font-semibold text-fg' : 'text-fg-2'}`}>{n}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Key = ({ color, value, children }) => (
  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" /><span className="font-medium tabular-nums text-fg">{value}</span>{children}</span>
);

/**
 * What got finished in a period: one big number, and the days behind it in the picture this person likes best
 * (remembered on this device). Touching a day puts that day's numbers in place of the total.
 */
export default function WorkChart({ points: raw, unit, period }) {
  const [kind, setKind] = useState(savedKind);
  const [picked, setPicked] = useState(null);
  const [box, width] = useWidth();

  const points = [];
  for (const p of raw) {
    const before = points.at(-1);
    points.push({ ...p, doneSoFar: (before?.doneSoFar || 0) + p.completed, newSoFar: (before?.newSoFar || 0) + p.created });
  }
  const total = (key) => points.reduce((sum, p) => sum + p[key], 0);
  const active = kind !== 'list' && picked !== null && picked < points.length ? picked : null;
  const day = active === null ? null : points[active];
  const adding = kind === 'line';
  const all = { completed: total('completed'), created: total('created'), rejected: total('rejected') };
  const backSoFar = day && points.slice(0, active + 1).reduce((sum, p) => sum + p.rejected, 0);
  const now = !day ? all : adding ? { completed: day.doneSoFar, created: day.newSoFar, rejected: backSoFar } : day;
  const nothing = !all.completed && !all.created && !all.rejected;
  const drawn = points.length > 1 && !nothing;

  const choose = (value) => {
    setKind(value);
    setPicked(null);
    try { localStorage.setItem(KEY, value); } catch { /* private mode: lasts for this visit only */ }
  };
  const move = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - rect.left) / rect.width;
    const i = adding ? Math.round(share * (points.length - 1)) : Math.floor(share * points.length);
    setPicked(Math.max(0, Math.min(points.length - 1, i)));
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape') setPicked(null);
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    setPicked((i) => Math.max(0, Math.min(points.length - 1, i === null ? points.length - 1 : i + step)));
  };

  return (
    <section aria-label="Finished work" className="min-w-0">
      <div aria-live="polite">
        <p className="flex items-baseline gap-2.5">
          <span className="text-[2.75rem] font-semibold leading-none tracking-tight text-fg">{now.completed.toLocaleString()}</span>
          <span className="flex items-center gap-1.5 text-base text-fg-2"><span className="h-2 w-2 rounded-full" style={{ background: FINISHED }} aria-hidden="true" />finished</span>
        </p>
        <p className="mt-1.5 text-sm text-fg-3">{!day ? period : adding ? `Up to ${day.name}` : day.name}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-3">
        <Key color={NEW} value={now.created}>new</Key>
        <Key color={BACK} value={now.rejected}>sent back</Key>
      </div>

      <div ref={box} className="mt-4">
        {nothing ? <p className="text-sm text-fg-3">Finished work shows here as it happens.</p> : drawn && (
          <>
            <Segmented label="Chart" options={KINDS} value={kind} onChange={choose} className="mb-4 max-sm:flex max-sm:[&>button]:flex-1" />
            {kind === 'calendar' ? (
              <div onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}><Calendar points={points} unit={unit} active={active} onPick={setPicked} /></div>
            ) : kind === 'list' ? <List points={points} /> : (
              <div
                role="img" tabIndex={0} className="cursor-crosshair touch-pan-y outline-offset-4"
                aria-label={`${adding ? 'Added up' : `Per ${unit}`}: ${all.completed} finished, ${all.created} new, ${all.rejected} sent back. Use the arrow keys to read each one, or choose List.`}
                onPointerDown={move} onPointerMove={move} onPointerCancel={() => setPicked(null)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)} onBlur={() => setPicked(null)} onKeyDown={onKeyDown}
              >
                <svg width={width} height={HEIGHT} className="block max-w-full overflow-visible" aria-hidden="true">
                  {adding ? <Line points={points} active={active} width={width} /> : <Bars points={points} active={active} width={width} />}
                </svg>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
