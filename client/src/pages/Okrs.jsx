import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Plus, CalendarRange, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../components/PageHeader';
import GoalMap from '../components/okr/GoalMap';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { okrApi, errorMessage } from '../services/okrApi';
import { LEVELS, LEVEL_LABELS, formatRange, formatValue, pickDefaultCycle, checkinAgeLabel, needsUpdate } from '../utils/okr';
import { CardSkeleton } from '../components/SkeletonLoader';
import ObjectiveCard, { EmptyState } from '../components/okr/ObjectiveCard';
import CycleModal from '../components/okr/CycleModal';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import CheckinModal from '../components/okr/CheckinModal';
import ProgressBar from '../components/okr/ProgressBar';
import useLookups from '../components/okr/useLookups';

export default function Okrs() {
  const { user, activeCompany } = useAuth();
  const { role, isOwner, isAdmin, isSuperAdmin } = usePermissions();
  const companyId = activeCompany?.id;
  const canManageCycles = isOwner || isAdmin || isSuperAdmin;

  const [cycles, setCycles] = useState([]);
  const [cycleId, setCycleId] = useState(null);
  const [view, setView] = useState('ALL'); // ALL | MINE
  const [level, setLevel] = useState('ALL');
  const [objectives, setObjectives] = useState([]);
  const [mine, setMine] = useState({ objectives: [], keyResults: [] });
  const [truncated, setTruncated] = useState(false);
  const [state, setState] = useState({ loading: true, error: null });
  const [cyclesLoaded, setCyclesLoaded] = useState(false);
  const [showCycles, setShowCycles] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [checkinFor, setCheckinFor] = useState(null);
  const lookups = useLookups(companyId);
  const location = useLocation();
  const navigate = useNavigate();
  // Map on wide screens, list on phones, where the map would be too small to read. The choice is remembered.
  const [layout, setLayout] = useState(() => localStorage.getItem('ws_goal_layout') || (window.innerWidth < 768 ? 'LIST' : 'MAP'));
  const chooseLayout = (next) => { setLayout(next); localStorage.setItem('ws_goal_layout', next); };

  const cycle = useMemo(() => cycles.find((c) => c.id === cycleId) || null, [cycles, cycleId]);

  const loadCycles = useCallback(async () => {
    const res = await okrApi.listCycles(companyId);
    const list = res.cycles || [];
    setCycles(list);
    setCycleId((prev) => (list.some((c) => c.id === prev) ? prev : pickDefaultCycle(list)));
    return list;
  }, [companyId]);

  const loadContent = useCallback(async () => {
    if (!cycleId) {
      setObjectives([]);
      setMine({ objectives: [], keyResults: [] });
      return;
    }
    if (view === 'MINE') {
      const res = await okrApi.getMine(companyId, { cycle: cycleId });
      setMine({ objectives: res.objectives || [], keyResults: res.keyResults || [] });
    } else {
      const res = await okrApi.listObjectives(companyId, { cycle: cycleId });
      setObjectives(res.objectives || []);
      setTruncated(Boolean(res.truncated));
    }
  }, [companyId, cycleId, view]);

  // Load cycles first (and again after a company switch), then the content for the chosen cycle.
  // `cyclesLoaded` keeps the "no cycle yet" empty state from flashing before the cycles arrive.
  const loadAll = useCallback(async () => {
    if (!companyId) return;
    setCyclesLoaded(false);
    setState({ loading: true, error: null });
    try {
      await loadCycles();
      setCyclesLoaded(true);
    } catch (err) {
      setState({ loading: false, error: errorMessage(err, 'Could not load OKR cycles.') });
    }
  }, [companyId, loadCycles]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!companyId || !cyclesLoaded) return undefined;
    if (!cycleId) {
      setState({ loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    setState({ loading: true, error: null });
    loadContent()
      .then(() => { if (!cancelled) setState({ loading: false, error: null }); })
      .catch((err) => { if (!cancelled) setState({ loading: false, error: errorMessage(err, 'Could not load objectives.') }); });
    return () => { cancelled = true; };
  }, [companyId, cyclesLoaded, cycleId, loadContent]);

  const reload = async () => {
    try {
      await loadCycles();
      await loadContent();
    } catch (err) {
      setState({ loading: false, error: errorMessage(err, 'Could not refresh.') });
    }
  };

  const openCreate = () => { lookups.load(); setShowForm(true); };

  const grouped = useMemo(() => {
    const list = level === 'ALL' ? objectives : objectives.filter((o) => o.level === level);
    return LEVELS.map((l) => ({ level: l, items: list.filter((o) => o.level === l) })).filter((g) => g.items.length > 0);
  }, [objectives, level]);

  const closed = cycle?.status === 'CLOSED';
  const ownerOverride = isOwner || isSuperAdmin;
  const showMap = view === 'ALL' && layout === 'MAP';
  const mapObjectives = useMemo(() => objectives.filter((o) => o.status !== 'ARCHIVED'), [objectives]);

  // "Create a goal" from the top bar, Home or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || !cyclesLoaded || state.loading) return;
    if (cycle && (!closed || ownerOverride)) openCreate();
    else if (!cycle && canManageCycles) setShowCycles(true);
    else toast('An Owner or Admin needs to open a goal cycle first.');
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, cyclesLoaded, state.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      <PageHeader
        title="Goals"
        description={`Objectives and key results for ${activeCompany?.name}`}
        actions={(
          <>
            {cycles.length > 0 && (
              <div>
                <label htmlFor="okr-cycle" className="sr-only">Cycle</label>
                <select id="okr-cycle" className="ws-input" value={cycleId || ''} onChange={(e) => setCycleId(e.target.value)}>
                  {cycles.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'CLOSED' ? ' (closed)' : ''}</option>)}
                </select>
              </div>
            )}
            {canManageCycles && (
              <button type="button" className="ws-btn-secondary" onClick={() => setShowCycles(true)}>
                <CalendarRange className="w-4 h-4" aria-hidden="true" /><span>Manage cycles</span>
              </button>
            )}
            {cycle && (!closed || ownerOverride) && (
              <button type="button" className="ws-btn-primary" onClick={openCreate}>
                <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
              </button>
            )}
          </>
        )}
      />

      {cycle && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs font-bold self-start" role="tablist" aria-label="View">
            {[['ALL', 'All objectives'], ['MINE', 'My OKRs']].map(([k, label]) => (
              <button
                key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
                className={`px-3 py-1.5 rounded-lg transition ${view === k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-slate-500 font-medium">{formatRange(cycle)}</p>
            {view === 'ALL' && (
              <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs font-bold" role="group" aria-label="Layout">
                {[['MAP', 'Map'], ['LIST', 'List']].map(([k, label]) => (
                  <button
                    key={k} type="button" aria-pressed={layout === k} onClick={() => chooseLayout(k)}
                    className={`px-3 py-1.5 rounded-lg transition ${layout === k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {closed && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600" role="status">
          This cycle is closed. Objectives are read-only{ownerOverride ? ' (as an Owner you can still make changes)' : ''}.
        </div>
      )}

      {view === 'ALL' && layout === 'LIST' && cycle && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by level">
          {['ALL', ...LEVELS].map((l) => (
            <button
              key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${level === l ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}
            >
              {l === 'ALL' ? 'All levels' : LEVEL_LABELS[l]}
            </button>
          ))}
        </div>
      )}

      {state.error ? (
        <div className="ws-card p-8 text-center max-w-lg mx-auto" role="alert">
          <p className="text-sm font-bold text-slate-900 mb-1">Something went wrong</p>
          <p className="text-xs text-slate-500 mb-4">{state.error}</p>
          <button type="button" className="ws-btn-secondary" onClick={loadAll}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" /><span>Try again</span>
          </button>
        </div>
      ) : state.loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
      ) : cycles.length === 0 ? (
        <EmptyState
          title="No OKR cycle yet"
          body={canManageCycles ? 'Create a cycle, such as a quarter, to start setting objectives.' : 'Your Owner or an Admin needs to create an OKR cycle first.'}
        >
          {canManageCycles && (
            <button type="button" className="ws-btn-primary" onClick={() => setShowCycles(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" /><span>Create the first cycle</span>
            </button>
          )}
        </EmptyState>
      ) : view === 'MINE' ? (
        <MineView mine={mine} cycleStatus={cycle?.status} canCheckin={!closed || ownerOverride} canCreate={!closed || ownerOverride} onCheckin={setCheckinFor} onNew={openCreate} />
      ) : showMap && mapObjectives.length > 0 ? (
        <>
          <GoalMap key={cycleId} objectives={mapObjectives} companyName={activeCompany?.name} />
          {truncated && <p className="text-xs text-slate-500">Showing the first 500 goals.</p>}
        </>
      ) : grouped.length === 0 || showMap ? (
        <EmptyState
          title={showMap || level === 'ALL' ? 'No goals in this cycle' : `No ${LEVEL_LABELS[level].toLowerCase()} objectives`}
          body={closed ? 'Nothing was recorded in this cycle.' : 'Start with one company goal. Other goals can then support it.'}
        >
          {(!closed || ownerOverride) && (
            <button type="button" className="ws-btn-primary" onClick={openCreate}>
              <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
            </button>
          )}
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {grouped.map((g) => (
            <section key={g.level} aria-labelledby={`lvl-${g.level}`}>
              <h2 id={`lvl-${g.level}`} className="text-sm font-extrabold text-slate-900 mb-3">
                {LEVEL_LABELS[g.level]} <span className="text-slate-400 font-bold">{g.items.length}</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {g.items.map((o) => <ObjectiveCard key={o.id} objective={o} />)}
              </div>
            </section>
          ))}
          {truncated && <p className="text-xs text-slate-500">Showing the first 500 objectives. Narrow the list with a level filter.</p>}
        </div>
      )}

      {canManageCycles && (
        <CycleModal isOpen={showCycles} onClose={() => setShowCycles(false)} companyId={companyId} cycles={cycles} onChanged={reload} />
      )}
      <ObjectiveFormModal
        isOpen={showForm} onClose={() => setShowForm(false)} companyId={companyId} cycleId={cycleId}
        role={isSuperAdmin ? 'OWNER' : role} currentUserId={user?.id}
        members={lookups.members} departments={lookups.departments} candidateParents={objectives}
        onSaved={reload}
      />
      <CheckinModal isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor} onSaved={reload} />
    </div>
  );
}

function MineView({ mine, cycleStatus, canCheckin, canCreate, onCheckin, onNew }) {
  if (mine.objectives.length === 0 && mine.keyResults.length === 0) {
    return (
      <EmptyState title="Nothing assigned to you in this cycle" body="Objectives you own and key results assigned to you appear here.">
        {canCreate && (
          <button type="button" className="ws-btn-primary" onClick={onNew}>
            <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
          </button>
        )}
      </EmptyState>
    );
  }
  return (
    <div className="space-y-8">
      {mine.objectives.length > 0 && (
        <section aria-labelledby="mine-obj">
          <h2 id="mine-obj" className="text-sm font-extrabold text-slate-900 mb-3">
            Objectives I own <span className="text-slate-400 font-bold">{mine.objectives.length}</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {/* /me returns only the caller's own objectives and no owner profile, so label them "You". */}
            {mine.objectives.map((o) => <ObjectiveCard key={o.id} objective={{ ...o, owner: { name: 'You' } }} />)}
          </div>
        </section>
      )}
      {mine.keyResults.length > 0 && (
        <section aria-labelledby="mine-kr">
          <h2 id="mine-kr" className="text-sm font-extrabold text-slate-900 mb-3">
            Key results I own <span className="text-slate-400 font-bold">{mine.keyResults.length}</span>
          </h2>
          <div className="ws-card divide-y divide-slate-100">
            {mine.keyResults.map((k) => (
              <div key={k.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">{k.title}</p>
                  <Link to={`/okrs/${k.objective.id}`} className="text-xs text-slate-500 hover:text-slate-900 truncate block">{k.objective.title}</Link>
                  <p className="text-[11px] text-slate-500 font-semibold mt-1 flex items-center gap-2 flex-wrap">
                    <span>{checkinAgeLabel(k)}</span>
                    {needsUpdate(k, { objectiveStatus: k.objective.status, cycleStatus }) && (
                      <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs update</span>
                    )}
                  </p>
                  <div className="mt-2 max-w-xs"><ProgressBar value={k.progress?.progress_pct ?? 0} thin label={`Progress of ${k.title}`} /></div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-600">{formatValue(k, k.current_value)} / {formatValue(k, k.target_value)}</span>
                  {canCheckin && <button type="button" className="ws-btn-secondary" onClick={() => onCheckin(k)}>Check in</button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
