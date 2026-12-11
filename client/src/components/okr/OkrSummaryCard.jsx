import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, ArrowRight } from 'lucide-react';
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

  const load = useCallback(async () => {
    if (!companyId) return;
    setState((s) => ({ ...s, loading: true, error: null }));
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
      setState((s) => ({ ...s, loading: false, error: errorMessage(err, 'Could not load OKRs.') }));
    }
  }, [companyId]);

  useEffect(() => { load(); }, [load]);

  const { loading, error, cycle, objectives, mine } = state;
  const active = objectives.filter((o) => o.status === 'ACTIVE');
  const counts = Object.fromEntries(Object.keys(HEALTH).map((k) => [k, active.filter((o) => o.progress?.health === k).length]));
  const myObjectives = (mine?.objectives || []).filter((o) => o.status === 'ACTIVE');
  const stale = (mine?.keyResults || []).filter((k) => needsUpdate(k, { objectiveStatus: k.objective?.status, cycleStatus: cycle?.status })).length;

  return (
    <section className="p-4 sm:p-6 space-y-4" aria-labelledby="dash-okr-heading">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="dash-okr-heading" className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Target className="w-4 h-4 text-[#3f6212]" aria-hidden="true" />OKRs{cycle ? <span className="text-slate-400 font-bold">{cycle.name}</span> : null}
          </h2>
          <p className="text-[11px] text-slate-500 font-medium mt-0.5">Objective health across the company and your own goals</p>
        </div>
        <Link to="/okrs" className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 shrink-0">
          View all <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" aria-label="Loading OKRs" />
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 px-4 py-3 text-xs text-slate-600 flex items-center justify-between gap-3" role="alert">
          <span>{error}</span>
          <button type="button" className="ws-btn-secondary" onClick={load}>Try again</button>
        </div>
      ) : !cycle ? (
        <p className="text-xs text-slate-500">No OKR cycle yet. <Link to="/okrs" className="font-bold text-slate-700 underline">Open OKRs</Link></p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(HEALTH).map(([key, meta]) => (
              <div key={key} className="rounded-2xl border border-slate-100 p-3">
                <p className="text-2xl font-black text-slate-900">{counts[key]}</p>
                <span className={`ws-badge whitespace-nowrap ${meta.badge}`}>{meta.label}</span>
              </div>
            ))}
            <p className="col-span-3 text-[11px] text-slate-500 font-medium">
              {active.length} active objective{active.length === 1 ? '' : 's'}
              {active.length - Object.values(counts).reduce((a, b) => a + b, 0) > 0 ? ', some without key results yet' : ''}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">My objectives</p>
            {myObjectives.length === 0 ? (
              <p className="text-xs text-slate-500">You do not own an active objective in this cycle.</p>
            ) : (
              myObjectives.slice(0, MAX_MINE).map((o) => (
                <Link key={o.id} to={`/okrs/${o.id}`} className="block rounded-2xl border border-slate-100 p-3 hover:bg-slate-50 transition">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{o.title}</span>
                    <HealthBadge health={o.progress?.health} />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1"><ProgressBar value={o.progress?.progress_pct ?? 0} elapsed={o.progress?.elapsed_pct} health={o.progress?.health} thin label={`Progress of ${o.title}`} /></div>
                    <span className="text-[11px] font-bold text-slate-600 w-10 text-right">{formatPct(o.progress?.progress_pct ?? 0)}</span>
                  </div>
                </Link>
              ))
            )}
            {myObjectives.length > MAX_MINE && <Link to="/okrs" className="text-[11px] font-bold text-slate-500 hover:text-slate-900">and {myObjectives.length - MAX_MINE} more</Link>}
            {stale > 0 && (
              <p className="text-xs font-semibold text-amber-700">
                {stale} of your key results {stale === 1 ? 'needs' : 'need'} an update. <Link to="/okrs" className="underline">Check in</Link>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
