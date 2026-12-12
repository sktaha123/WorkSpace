import { useEffect, useRef, useState } from 'react';

// The sign-in graphic: one example goal receiving one check-in. It follows the product's real rules
// (supabase view objective_progress): a goal's progress is the average of its key results, and its
// status compares that progress with how much of the period has passed.
const ELAPSED = 60;
const KEY_RESULTS = [
  { name: 'Paying customers', from: 0, to: 100, before: 40, after: 64, show: (v) => `${v} of 100` },
  { name: 'Monthly churn', from: 8, to: 5, before: 6.5, after: 6.5, show: (v) => `${v}%, target 5%` },
  { name: 'Annual plan customers', from: 0, to: 40, before: 18, after: 18, show: (v) => `${v} of 40` },
];
const percent = (kr, value) => Math.max(0, Math.min(100, ((value - kr.from) / (kr.to - kr.from)) * 100));
const totalFor = (key) => Math.round(KEY_RESULTS.reduce((sum, kr) => sum + percent(kr, kr[key]), 0) / KEY_RESULTS.length);

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useCountUp(target) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (start === target || reducedMotion()) {
      setShown(target);
      return undefined;
    }
    let frame;
    const began = performance.now();
    const step = (now) => {
      const t = Math.min((now - began) / 600, 1);
      setShown(Math.round(start + (target - start) * t));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

const Bar = ({ value, className }) => (
  <div className={`rounded-full bg-slate-100 ${className}`}>
    <div className="h-full rounded-full bg-slate-900 transition-[width] duration-700 ease-ws" style={{ width: `${value}%` }} />
  </div>
);

export default function GoalPreview() {
  const [done, setDone] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    timer.current = setTimeout(() => setDone(true), 2600);
    return () => clearTimeout(timer.current);
  }, []);

  const key = done ? 'after' : 'before';
  const total = totalFor(key);
  const shown = useCountUp(total);
  const onTrack = total >= ELAPSED - 10;

  return (
    <div className="ws-card w-full max-w-md p-5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-500">Company goal (example)</span>
        <span className={`ws-badge ${onTrack ? 'ws-badge-green' : 'ws-badge-amber'}`}>{onTrack ? 'On track' : 'At risk'}</span>
      </div>
      <p className="mt-1.5 text-[15px] font-semibold text-slate-900">Grow revenue sustainably</p>

      <div className="mt-4 flex items-end justify-between gap-3">
        <span className="text-4xl font-semibold leading-none tracking-tight text-slate-900 tabular-nums">{shown}%</span>
        <span className="text-xs text-slate-500">{ELAPSED}% of the quarter has passed</span>
      </div>
      <div className="relative mt-3">
        <Bar value={total} className="h-1.5" />
        <span className="absolute -inset-y-1 w-0.5 bg-slate-500" style={{ left: `${ELAPSED}%` }} />
      </div>

      <ul className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
        {KEY_RESULTS.map((kr) => (
          <li key={kr.name} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-900">{kr.name}</span>
              <span className="text-xs text-slate-500 tabular-nums">{kr.show(kr[key])}</span>
            </div>
            <Bar value={percent(kr, kr[key])} className="mt-2 h-[3px]" />
          </li>
        ))}
      </ul>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500" aria-live="polite">
          {done ? 'Check-in saved' : 'Paying customers is due for a check-in'}
        </span>
        <button
          type="button"
          className="ws-btn-secondary !px-3 !py-1.5 !text-xs"
          onClick={() => {
            clearTimeout(timer.current);
            setDone((value) => !value);
          }}
        >
          {done ? 'Reset' : 'Log check-in'}
        </button>
      </div>
    </div>
  );
}
