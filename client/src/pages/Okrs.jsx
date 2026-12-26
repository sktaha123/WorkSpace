import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Plus, CalendarRange, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import MoreMenu from '../components/ui/MoreMenu';
import Filters, { FilterField } from '../components/ui/Filters';
import useBeside from '../hooks/useBeside';
import SidePanel from '../components/ui/SidePanel';
import ObjectiveDetail from './ObjectiveDetail';
import PageHeader from '../components/PageHeader';
import GoalMap from '../components/okr/GoalMap';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { withMemory } from '../services/memory';
import { okrApi, errorMessage } from '../services/okrApi';
import { LEVELS, LEVEL_LABELS, formatRange, formatValue, healthMeta, pickDefaultCycle, checkinAgeLabel, needsUpdate } from '../utils/okr';
import { cycleTiming } from '../utils/cycle';
import { useIsPhone } from '../hooks/useIsPhone';
import { SkeletonBody } from '../components/SkeletonLoader';
import { EmptyState } from '../components/okr/ObjectiveCard';
import PaceBoard from '../components/okr/PaceBoard';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import CycleModal from '../components/okr/CycleModal';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import CheckinModal from '../components/okr/CheckinModal';
import ProgressBar from '../components/okr/ProgressBar';
import useLookups from '../components/okr/useLookups';

const HEALTH_KEYS = ['ON_TRACK', 'AT_RISK', 'OFF_TRACK'];

/** Each goal followed by the goals that support it, with how deep each one sits. */
function alignmentOrder(goals) {
  const ids = new Set(goals.map((g) => g.id));
  const children = new Map();
  goals.forEach((g) => {
    const parent = ids.has(g.parent_id) ? g.parent_id : null;
    children.set(parent, [...(children.get(parent) || []), g]);
  });
  const ordered = [];
  const depths = new Map();
  const visit = (goal, depth) => {
    if (depths.has(goal.id)) return;
    depths.set(goal.id, depth);
    ordered.push(goal);
    (children.get(goal.id) || []).forEach((child) => visit(child, depth + 1));
  };
  (children.get(null) || []).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)).forEach((g) => visit(g, 0));
  return { ordered, depths };
}

const WHOSE = [{ value: 'ALL', label: 'Everyone' }, { value: 'MINE', label: 'Mine' }];
const LAYOUTS = [{ value: 'LIST', label: 'List' }, { value: 'MAP', label: 'Map' }];

export default function Okrs() {
  const { user, activeCompany } = useAuth();
  const { role, isOwner, isAdmin, isSuperAdmin, canCreateGoals } = usePermissions();
  const companyId = activeCompany?.id;
  const canManageCycles = isOwner || isAdmin || isSuperAdmin;

  const [cycles, setCycles] = useState([]);
  const [cycleId, setCycleId] = useState(null);
  const [view, setView] = useState('ALL'); // ALL | MINE
  const [level, setLevel] = useState('ALL');
  const isPhone = useIsPhone();
  const [health, setHealth] = useState(null); // phones: the overview filters the list by health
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
  const beside = useBeside('goal');
  // The list shows alignment and pace together; the map is the second view. The choice is remembered.
  const [layout, setLayout] = useState(() => localStorage.getItem('ws_goal_layout') || 'LIST');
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
      const asked = { used: false };
      await withMemory(asked, loadCycles);
      setCyclesLoaded(true);
      if (asked.used) loadCycles().catch(() => {}); // shown from memory: now the current ones
    } catch (err) {
      setState({ loading: false, error: errorMessage(err, 'Could not load the goal cycles.') });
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
    const asked = { used: false };
    setState({ loading: true, error: null });
    withMemory(asked, loadContent)
      .then(() => {
        if (cancelled) return;
        setState({ loading: false, error: null });
        if (asked.used) loadContent().catch(() => {});
      })
      .catch((err) => { if (!cancelled) setState({ loading: false, error: errorMessage(err, 'Could not load goals.') }); });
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

  // A failed background refresh leaves the current goals on screen.
  useLive(() => { if (cyclesLoaded) loadCycles().then(loadContent).catch(() => {}); }, ['okrs', 'departments']);

  const openCreate = () => { lookups.load(); setShowForm(true); };

  const visibleGoals = useMemo(() => {
    if (level === 'ALL') return alignmentOrder(objectives);
    return { ordered: objectives.filter((o) => o.level === level), depths: undefined };
  }, [objectives, level]);
  const healthOf = (goal) => (HEALTH_KEYS.includes(goal.progress?.health) ? goal.progress.health : 'NONE');
  const healthCount = (key) => visibleGoals.ordered.filter((g) => healthOf(g) === key).length;
  const listed = isPhone && health
    ? { ordered: visibleGoals.ordered.filter((g) => healthOf(g) === health), depths: undefined }
    : visibleGoals;
  const timing = cycleTiming(cycle);

  const closed = cycle?.status === 'CLOSED';
  const ownerOverride = isOwner || isSuperAdmin;
  const showMap = view === 'ALL' && layout === 'MAP';
  const mapObjectives = useMemo(() => objectives.filter((o) => o.status !== 'ARCHIVED'), [objectives]);

  // "Create a goal" from the top bar, Home or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || !cyclesLoaded || state.loading) return;
    if (!canCreateGoals) { /* employees do not create goals */ }
    else if (cycle && (!closed || ownerOverride)) openCreate();
    else if (!cycle && canManageCycles) setShowCycles(true);
    else toast('An owner or admin needs to start a goal cycle first.');
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, cyclesLoaded, state.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (beside.id && !beside.wide) return <Navigate to={`/okrs/${beside.id}`} replace />;

  const chosen = [cycleId !== pickDefaultCycle(cycles) && cycle?.name, view === 'ALL' && layout === 'LIST' && level !== 'ALL' && LEVEL_LABELS[level]].filter(Boolean).join(', ');

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Goals"
        description="What the company, each department and each person want to achieve this cycle."
        more={canManageCycles && <MoreMenu items={[{ label: 'Manage cycles', icon: CalendarRange, onClick: () => setShowCycles(true) }]} />}
        actions={(
          <>
            {canCreateGoals && cycle && (!closed || ownerOverride) && (
              <button type="button" className="ws-btn-primary max-lg:hidden" onClick={openCreate}>
                <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
              </button>
            )}
          </>
        )}
      />

      {cycle && (
        <div className="flex items-center gap-2">
          <Segmented label="Whose goals" value={view} onChange={setView} options={WHOSE} />
          {!isPhone && view === 'ALL' && <Segmented label="Layout" value={layout} onChange={chooseLayout} options={LAYOUTS} />}
          {(cycles.length > 1 || view === 'ALL') && (
            <Filters active={chosen} onClear={() => { setCycleId(pickDefaultCycle(cycles)); setLevel('ALL'); }}>
              {cycles.length > 1 && (
                <FilterField label="Cycle">
                  <select id="okr-cycle" aria-label="Cycle" className="ws-input" value={cycleId || ''} onChange={(e) => setCycleId(e.target.value)}>
                    {cycles.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'CLOSED' ? ' (closed)' : ''}</option>)}
                  </select>
                </FilterField>
              )}
              {view === 'ALL' && layout === 'LIST' && (
                <FilterField label="Level">
                  <select aria-label="Level" className="ws-input" value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="ALL">All levels</option>
                    {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l]}</option>)}
                  </select>
                </FilterField>
              )}
              {isPhone && view === 'ALL' && <FilterField label="Show as"><Segmented label="Layout" value={layout} onChange={chooseLayout} options={LAYOUTS} className="!flex" /></FilterField>}
            </Filters>
          )}
          <p className={`ml-auto hidden text-xs text-fg-3 ${beside.id ? '' : 'lg:block'}`}>{cycle.name}, {formatRange(cycle)}</p>
        </div>
      )}

      {cycle && view === 'ALL' && !state.loading && !state.error && visibleGoals.ordered.length > 0 && (
        <Overview
          note={timing ? `${timing.text} in ${cycle.name}` : null}
          segments={[...HEALTH_KEYS, 'NONE'].map((key) => ({
            key, label: healthMeta(key).label, bar: key === 'NONE' ? 'bg-fg-3' : healthMeta(key).bar, value: healthCount(key),
          }))}
          selected={layout === 'LIST' ? health : null}
          onSelect={layout === 'LIST' ? setHealth : undefined}
        />
      )}

      {closed && (
        <div className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-fg-2" role="status">
          This cycle is closed. Objectives are read-only{ownerOverride ? ' (as an Owner you can still make changes)' : ''}.
        </div>
      )}

      {state.error ? (
        <div className="ws-section p-8 text-center max-w-lg mx-auto" role="alert">
          <p className="text-sm font-bold text-fg mb-1">Something went wrong</p>
          <p className="text-xs text-fg-3 mb-4">{state.error}</p>
          <button type="button" className="ws-btn-secondary" onClick={loadAll}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" /><span>Try again</span>
          </button>
        </div>
      ) : state.loading ? (
        <SkeletonBody overview />
      ) : cycles.length === 0 ? (
        <EmptyState
          title="No goal cycle yet"
          body={canManageCycles ? 'Create a cycle, such as a quarter, to start setting goals.' : 'An owner or admin needs to create a goal cycle first.'}
        >
          {canManageCycles && (
            <button type="button" className="ws-btn-primary" onClick={() => setShowCycles(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" /><span>Create the first cycle</span>
            </button>
          )}
        </EmptyState>
      ) : view === 'MINE' ? (
        <MineView mine={mine} beside={beside} cycle={cycle} cycleStatus={cycle?.status} canCheckin={!closed || ownerOverride} canCreate={canCreateGoals && (!closed || ownerOverride)} onCheckin={setCheckinFor} onNew={openCreate} />
      ) : showMap && mapObjectives.length > 0 ? (
        <>
          <GoalMap key={cycleId} objectives={mapObjectives} companyName={activeCompany?.name} />
          {truncated && <p className="text-xs text-fg-3">Showing the first 500 goals.</p>}
        </>
      ) : visibleGoals.ordered.length === 0 || showMap ? (
        <EmptyState
          title={showMap || level === 'ALL' ? 'No goals in this cycle' : `No ${LEVEL_LABELS[level].toLowerCase()} objectives`}
          body={closed ? 'Nothing was recorded in this cycle.' : canCreateGoals ? 'Start with one company goal. Other goals can then support it.' : 'Goals set for your company and team appear here.'}
        >
          {canCreateGoals && (!closed || ownerOverride) && (
            <button type="button" className="ws-btn-primary" onClick={openCreate}>
              <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
            </button>
          )}
        </EmptyState>
      ) : (
        <>
          <section className="ws-section overflow-hidden" aria-label="Goals">
            <PaceBoard cycle={cycle} goals={listed.ordered} depths={listed.depths} detail beside={beside} />
          </section>
          {truncated && <p className="text-xs text-fg-3">Showing the first 500 goals. Narrow the list with a level.</p>}
        </>
      )}

      {beside.id && (
        <SidePanel title="Goal" to={`/okrs/${beside.id}`} onClose={beside.close}>
          <ObjectiveDetail key={beside.id} id={beside.id} onClose={beside.close} onGoal={beside.onLink} />
        </SidePanel>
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

function MineView({ mine, beside, cycle, cycleStatus, canCheckin, canCreate, onCheckin, onNew }) {
  if (mine.objectives.length === 0 && mine.keyResults.length === 0) {
    return (
      <EmptyState title="Nothing assigned to you in this cycle" body="Goals you own and key results assigned to you appear here.">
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
        <section aria-labelledby="mine-obj" className="ws-section overflow-hidden">
          <h2 id="mine-obj" className="border-b border-line px-4 py-3.5 text-sm font-semibold text-fg sm:px-5">
            Goals I own <span className="font-normal text-fg-3">{mine.objectives.length}</span>
          </h2>
          {/* /me returns only the caller's own goals and no owner profile, so label them "You". */}
          <PaceBoard cycle={cycle} goals={mine.objectives.map((o) => ({ ...o, owner: { name: 'You' } }))} detail beside={beside} />
        </section>
      )}
      {mine.keyResults.length > 0 && (
        <section aria-labelledby="mine-kr">
          <h2 id="mine-kr" className="mb-3 text-sm font-semibold text-fg">
            Key results I own <span className="font-normal text-fg-3">{mine.keyResults.length}</span>
          </h2>
          <div className="ws-section divide-y divide-line">
            {mine.keyResults.map((k) => (
              <div key={k.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-fg truncate">{k.title}</p>
                  <Link to={`/okrs/${k.objective.id}`} className="text-xs text-fg-3 hover:text-fg truncate block">{k.objective.title}</Link>
                  <p className="text-2xs text-fg-3 font-semibold mt-1 flex items-center gap-2 flex-wrap">
                    <span>{checkinAgeLabel(k)}</span>
                    {needsUpdate(k, { objectiveStatus: k.objective.status, cycleStatus }) && (
                      <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs update</span>
                    )}
                  </p>
                  <div className="mt-2 max-w-xs"><ProgressBar value={k.progress?.progress_pct ?? 0} thin label={`Progress of ${k.title}`} /></div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-fg-2">{formatValue(k, k.current_value)} / {formatValue(k, k.target_value)}</span>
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
