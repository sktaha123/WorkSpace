import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { okrApi } from '../services/okrApi';
import { pickDefaultCycle } from '../utils/okr';
import { cycleTiming } from '../utils/cycle';

/** Top bar: which OKR cycle you are in and how far through it, on every screen. */
export default function CycleChip({ companyId }) {
  const { pathname } = useLocation();
  const [state, setState] = useState(null); // { companyId, cycle }

  // Re-read on navigation so a cycle created on the Goals screen shows up.
  useEffect(() => {
    if (!companyId) return undefined;
    let cancelled = false;
    okrApi.listCycles(companyId)
      .then(({ cycles = [] }) => {
        const id = pickDefaultCycle(cycles);
        if (!cancelled) setState({ companyId, cycle: cycles.find((c) => c.id === id) || null });
      })
      .catch(() => { if (!cancelled) setState(null); });
    return () => { cancelled = true; };
  }, [companyId, pathname]);

  const cycle = state && state.companyId === companyId ? state.cycle : null;
  const timing = cycleTiming(cycle);
  if (!timing) return null;

  return (
    <Link to="/okrs" className="hidden items-center gap-3 rounded-lg px-2 py-1 text-xs text-fg-3 hover:bg-surface-2 md:flex" title={`${cycle.name}: ${Math.round(timing.elapsed)}% of the cycle has passed`}>
      <span className="max-w-[160px] truncate font-medium text-fg-2">{cycle.name}</span>
      <span className="relative h-1 w-24 rounded-[2px] bg-surface-3" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 rounded-[2px] bg-fg-3" style={{ width: `${timing.elapsed}%` }} />
        <span className="absolute -inset-y-1 w-0.5 bg-accent-text ring-1 ring-surface" style={{ left: `calc(${timing.elapsed}% - 1px)` }} />
      </span>
      <span className="whitespace-nowrap">{timing.text}</span>
    </Link>
  );
}
