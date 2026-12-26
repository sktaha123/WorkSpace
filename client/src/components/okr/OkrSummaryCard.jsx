import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, ArrowRight } from 'lucide-react';
import useLive from '../../hooks/useLive';
import { useAuth } from '../../context/AuthContext';
import { okrApi, errorMessage } from '../../services/okrApi';
import { HEALTH, formatPct, needsUpdate, pickDefaultCycle } from '../../utils/okr';
import ProgressBar from './ProgressBar';
import HealthBadge from './HealthBadge';

const MAX_MINE = 3;

/**
 * Dashboard summary for the current OKR cycle: company-wide health counts, my objectives, and how many of my key
 * results need an update. Loads on its own, so a failure here never affects the rest of the dashboard.
 */
export default function OkrSummaryCard() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  const [state, setState] = useState({ loading: true, error: null, cycle: null, objectives: [], mine: null });

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!companyId) return;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { cycles = [] } = await okrApi.listCycles(companyId);
      const id = pickDefaultCycle(cycles);
      const cycle = cycles.find((c) => c.id === id) || null;
      if (!cycle) {
        setState({ loading: false, error: null, cycle: null, objectives: [], mine: null });
        return;
      }
      const [all, mine] = await Promise.all([
        okrApi.listObjectives(companyId, { cycle: cycle.id }),
        okrApi.getMine(companyId, { cycle: cycle.id }),
      ]);
      setState({ loading: false, error: null, cycle, objectives: all.objectives || [], mine });
    } catch (err) {
      if (!quiet) setState((s) => ({ ...s, loading: false, error: errorMessage(err, 'Could not load the goals.') }));
    }
  }, [companyId]);

  useEffect(() => { load(); }, [load]);
  useLive(() => load({ quiet: true }), ['okrs']);

  const { loading, error, cycle, objectives, mine } = state;
  const active = objectives.filter((o) => o.status === 'ACTIVE');
  const counts = Object.fromEntries(Object.keys(HEALTH).map((k) => [k, active.filter((o) => o.progress?.health === k).length]));
  const myObjectives = (mine?.objectives || []).filter((o) => o.status === 'ACTIVE');
  const stale = (mine?.keyResults || []).filter((k) => needsUpdate(k, { objectiveStatus: k.objective?.status, cycleStatus: cycle?.status })).length;

  return (
    <section className="ws-section space-y-4 p-4 sm:p-5" aria-labelledby="dash-okr-heading">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="dash-okr-heading" className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Target className="w-4 h-4 text-accent-text" aria-hidden="true" />Goals{cycle ? <span className="font-normal text-fg-3">{cycle.name}</span> : null}
          </h2>
          <p className="text-2xs text-fg-3 font-medium mt-0.5">Goal health across the company and your own goals</p>
        </div>
        <Link to="/okrs" className="-my-3 inline-flex items-center gap-1 py-3 text-xs font-bold text-fg-2 hover:text-fg shrink-0">
          View all <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="h-24 rounded-2xl bg-surface-2 animate-pulse" aria-busy="true" aria-label="Loading goals" />
      ) : error ? (
        <div className="rounded-2xl border border-line px-4 py-3 text-xs text-fg-2 flex items-center justify-between gap-3" role="alert">
          <span>{error}</span>
          <button type="button" className="ws-btn-secondary" onClick={() => load()}>Try again</button>
        </div>
      ) : !cycle ? (
        <p className="text-xs text-fg-3">No cycle yet. <Link to="/okrs" className="font-bold text-fg-2 underline">Open Goals</Link></p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(HEALTH).map(([key, meta]) => (
              <div key={key} className="border-l-2 border-line-strong pl-3">
                <p className="font-display font-medium text-3xl tabular-nums text-fg">{counts[key]}</p>
                <span className={`ws-badge whitespace-nowrap ${meta.badge}`}>{meta.label}</span>
              </div>
            ))}
            <p className="col-span-3 text-2xs text-fg-3 font-medium">
              {active.length} active goal{active.length === 1 ? '' : 's'}
              {active.length - Object.values(counts).reduce((a, b) => a + b, 0) > 0 ? ', some without key results yet' : ''}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-fg-3">My goals</p>
            {myObjectives.length === 0 ? (
              <p className="text-xs text-fg-3">You do not own an active goal in this cycle.</p>
            ) : (
              myObjectives.slice(0, MAX_MINE).map((o) => (
                <Link key={o.id} to={`/okrs/${o.id}`} className="block border-t border-line py-3 transition hover:opacity-75">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-fg truncate">{o.title}</span>
                    <HealthBadge health={o.progress?.health} />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1"><ProgressBar value={o.progress?.progress_pct ?? 0} elapsed={o.progress?.elapsed_pct} health={o.progress?.health} thin label={`Progress of ${o.title}`} /></div>
                    <span className="text-2xs font-bold text-fg-2 w-10 text-right">{formatPct(o.progress?.progress_pct ?? 0)}</span>
                  </div>
                </Link>
              ))
            )}
            {myObjectives.length > MAX_MINE && <Link to="/okrs" className="text-2xs font-bold text-fg-3 hover:text-fg">and {myObjectives.length - MAX_MINE} more</Link>}
            {stale > 0 && (
              <p className="text-xs font-semibold text-warn">
                {stale} of your key results {stale === 1 ? 'needs' : 'need'} an update. <Link to="/okrs" className="underline">Check in</Link>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
