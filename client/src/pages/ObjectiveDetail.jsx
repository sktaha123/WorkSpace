import EmptyState from '../components/EmptyState';
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { ArrowLeft, Plus, ChevronDown, ChevronRight, Pencil, Archive, Trash2 } from 'lucide-react';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { withMemory } from '../services/memory';
import { okrApi, errorMessage } from '../services/okrApi';
import { LEVEL_LABELS, STATUS_LABELS, KR_TYPE_LABELS, formatPct, formatValue, formatDate, checkinAgeLabel, needsUpdate } from '../utils/okr';
import { offerUndo } from '../utils/undo';
import { cycleTiming } from '../utils/cycle';
import Avatar from '../components/ui/Avatar';
import MoreMenu from '../components/ui/MoreMenu';
import PageTitle from '../components/PageTitle';
import ProgressBar from '../components/okr/ProgressBar';
import HealthBadge from '../components/okr/HealthBadge';
import CheckinModal from '../components/okr/CheckinModal';
import CheckinHistory from '../components/okr/CheckinHistory';
import KeyResultFormModal from '../components/okr/KeyResultFormModal';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import GoalWork from '../components/okr/GoalWork';
import useLookups from '../components/okr/useLookups';
import { RouteSkeleton, SkeletonBody } from '../components/SkeletonLoader';

const MAX_KEY_RESULTS = 10;

/** One goal. As a page of its own, or beside the list of goals: then `id` says which, and `onClose` and `onGoal` stay in the list. */
export default function ObjectiveDetail({ id, onClose, onGoal }) {
  const confirm = useConfirm();
  const params = useParams();
  const objectiveId = id || params.objectiveId;
  const beside = Boolean(id);
  const navigate = useNavigate();
  const { user, activeCompany } = useAuth();
  const { role, isOwner, isSuperAdmin } = usePermissions();
  const companyId = activeCompany?.id;

  const [objective, setObjective] = useState(null);
  const [cycle, setCycle] = useState(null);
  const [cycleObjectives, setCycleObjectives] = useState([]);
  const [state, setState] = useState({ loading: true, error: null, notFound: false });
  const [expanded, setExpanded] = useState({});
  const [historyKey, setHistoryKey] = useState(0);
  const [checkinFor, setCheckinFor] = useState(null);
  const [krForm, setKrForm] = useState({ open: false, keyResult: null });
  const views = [
    { value: 'results', label: 'Key results', count: objective?.keyResults.length },
    ...(objective?.work ? [{ value: 'work', label: 'Work', count: objective.work.projectCount + objective.work.taskCount }] : []),
    ...(objective?.children.length ? [{ value: 'support', label: 'Supported by', count: objective.children.length }] : []),
  ];
  const [view, open] = useView(views);
  const [showEdit, setShowEdit] = useState(false);
  const lookups = useLookups(companyId);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!companyId) return;
    try {
      const [res, cycles] = await Promise.all([okrApi.getObjective(companyId, objectiveId), okrApi.listCycles(companyId)]);
      setObjective(res.objective);
      setCycle((cycles.cycles || []).find((c) => c.id === res.objective.cycle_id) || null);
      setState({ loading: false, error: null, notFound: false });
    } catch (err) {
      if (err.response?.status === 404) setState({ loading: false, error: null, notFound: true });
      else if (!quiet) setState({ loading: false, error: errorMessage(err, 'Could not load this goal.'), notFound: false });
    }
  }, [companyId, objectiveId]);

  useEffect(() => {
    const asked = { used: false };
    setState({ loading: true, error: null, notFound: false });
    withMemory(asked, load).then(() => { if (asked.used) load({ quiet: true }); }); // what it was, then what it is now
  }, [load]);
  useLive(() => { setHistoryKey((n) => n + 1); load({ quiet: true }); }, ['okrs', 'tasks', 'projects']);

  const isArchived = objective?.status === 'ARCHIVED';
  const isClosed = cycle?.status === 'CLOSED';
  const ownerOverride = isOwner || isSuperAdmin;
  // The server is the authority; these only decide which buttons to draw.
  const canManage = Boolean(objective?.permissions?.canManage);
  const locked = isClosed && !ownerOverride;
  const canEditStructure = canManage && !locked && !isArchived;
  const canDelete = canManage && !locked && objective?.status === 'DRAFT' && objective.keyResults.length === 0 && objective.children.length === 0;

  const openEdit = () => {
    lookups.load();
    okrApi.listObjectives(companyId, { cycle: objective.cycle_id }).then((r) => setCycleObjectives(r.objectives || [])).catch(() => {});
    setShowEdit(true);
  };
  const openKr = (keyResult = null) => {
    lookups.load();
    setKrForm({ open: true, keyResult });
  };

  const archive = async () => {
    const { id: goalId, status } = objective;
    const undo = async () => {
      try { await okrApi.updateObjective(companyId, goalId, { status }); await load(); }
      catch (err) { toast.error(errorMessage(err, 'Could not undo that.')); }
    };
    try { await okrApi.archiveObjective(companyId, goalId); offerUndo('Goal archived', undo); await load({ quiet: true }); }
    catch (err) { toast.error(errorMessage(err, 'Could not archive.')); }
  };
  const restore = async () => {
    try { await okrApi.updateObjective(companyId, objective.id, { status: 'ACTIVE' }); toast.success('Goal restored'); await load(); }
    catch (err) { toast.error(errorMessage(err, 'Could not restore.')); }
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this draft goal?', message: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try { await okrApi.deleteObjective(companyId, objective.id); toast.success('Goal deleted'); if (beside) onClose(); else navigate('/okrs'); }
    catch (err) { toast.error(errorMessage(err, 'Could not delete.')); }
  };
  const removeKr = async (kr) => {
    if (!(await confirm({ title: 'Delete this key result?', message: `"${kr.title}" will be deleted. This cannot be undone.`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try { await okrApi.deleteKeyResult(companyId, kr.id); toast.success('Key result deleted'); await load(); }
    catch (err) { toast.error(errorMessage(err, 'Could not delete.')); }
  };

  if (state.loading) return beside ? <SkeletonBody /> : <RouteSkeleton />;
  if (state.notFound) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-10 text-center">
        <p className="text-base font-semibold text-fg mb-1">Goal not found</p>
        <p className="text-xs text-fg-3 mb-4">It may have been deleted, or it belongs to another company.</p>
        {beside ? <button type="button" className="ws-btn-secondary" onClick={onClose}>Close</button> : <Link to="/okrs" className="ws-btn-secondary">Back to goals</Link>}
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-10 text-center" role="alert">
        <p className="text-sm font-bold text-fg mb-1">Something went wrong</p>
        <p className="text-xs text-fg-3 mb-4">{state.error}</p>
        <button type="button" className="ws-btn-secondary" onClick={() => { setState({ loading: true, error: null, notFound: false }); load(); }}>Try again</button>
      </div>
    );
  }

  const p = objective.progress;
  const timing = cycleTiming(cycle);
  return (
    <div className={`@container w-full space-y-6 ${beside ? '' : 'max-w-5xl px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8'}`}>
      {!beside && <Link to="/okrs" className="max-lg:hidden inline-flex items-center gap-1.5 text-xs font-bold text-fg-3 hover:text-fg">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> All goals
      </Link>}

      {(isArchived || isClosed) && (
        <div className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-fg-2" role="status">
          {isArchived ? 'This goal is archived and read-only.' : 'This cycle is closed.'}
          {isClosed && !ownerOverride ? ' Changes are limited to Owners.' : ''}
        </div>
      )}

      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {objective.parent && (
              <Link to={`/okrs/${objective.parent.id}`} onClick={onGoal?.(objective.parent.id)} className="text-xs font-bold text-fg-3 hover:text-fg block mb-1 truncate">
                Supports: {objective.parent.title}
              </Link>
            )}
            {beside ? <h3 className="break-words font-display text-2xl font-medium leading-[1.12] tracking-[-0.02em] text-fg">{objective.title}</h3> : <PageTitle>{objective.title}</PageTitle>}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="ws-badge ws-badge-gray">{LEVEL_LABELS[objective.level]}</span>
              {objective.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[objective.status]}</span>}
              <HealthBadge health={p?.health} />
              {objective.health_override && <span className="text-2xs text-fg-3 font-semibold">set manually</span>}
            </div>
          </div>
          {canManage && (
            <div className="flex shrink-0 items-center gap-2">
              {isArchived && !locked && <button type="button" className="ws-btn-secondary" onClick={restore}>Restore</button>}
              <MoreMenu label="More for this goal" items={[
                !isArchived && canEditStructure && { label: 'Edit goal', icon: Pencil, onClick: openEdit },
                !isArchived && !locked && { label: 'Archive', icon: Archive, onClick: archive },
                canDelete && { label: 'Delete', icon: Trash2, onClick: remove, danger: true },
              ]} />
            </div>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-3xl font-semibold tracking-tight text-fg">{formatPct(p?.progress_pct ?? 0)}</p>
            {timing && <p className="text-xs text-fg-3">{timing.text}</p>}
          </div>
          <div className="mt-3"><ProgressBar value={p?.progress_pct ?? 0} elapsed={p?.elapsed_pct ?? timing?.elapsed} health={p?.health} label="Goal progress" /></div>
          <p className="mt-3 flex items-center gap-2 text-xs text-fg-3">
            {objective.owner && <Avatar name={objective.owner.name} src={objective.owner.avatar_url} size="xs" />}
            <span>{[objective.owner?.name || 'No owner', cycle && `${cycle.name}, ${formatDate(cycle.start_date)} to ${formatDate(cycle.end_date)}`].filter(Boolean).join(' · ')}</span>
          </p>
        </div>

        {objective.description && <p className="text-sm text-fg-2 whitespace-pre-wrap break-words">{objective.description}</p>}
      </div>

      <PageTabs views={views} view={view} onChange={open} />

      {view === 'results' && <section aria-labelledby="kr-heading" className="space-y-3">
        <h2 id="kr-heading" className={views.length > 1 ? 'sr-only' : 'text-sm font-semibold text-fg'}>Key results</h2>

        {objective.keyResults.length === 0 ? (
          <EmptyState scene="goals" title="How will you know it is done?" description={canEditStructure ? 'This goal stays at 0% until it has something to measure.' : 'This goal is not measured yet.'} action={canEditStructure && <button type="button" className="ws-btn-primary" onClick={() => openKr()}>Set how it is measured</button>} />
        ) : (
          <div className="ws-section divide-y divide-line">
            {objective.keyResults.map((k) => {
              const open = Boolean(expanded[k.id]);
              const pct = k.progress?.progress_pct ?? 0;
              const raw = k.progress?.achieved_pct;
              const showRaw = raw !== undefined && raw !== null && (Number(raw) > 100 || Number(raw) < 0);
              return (
                <div key={k.id} className="p-4">
                  <div className="flex flex-col @xl:flex-row @xl:items-center gap-3 justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-fg break-words">{k.title}</p>
                      <p className="text-2xs text-fg-3 font-semibold mt-0.5">
                        {KR_TYPE_LABELS[k.type]}{Number(k.weight) !== 1 && ` · weight ${k.weight}`}
                        {k.owner?.name ? ` · ${k.owner.name}` : ''}
                        {k.due_date ? ` · due ${formatDate(k.due_date)}` : ''}
                      </p>
                      <p className="text-2xs text-fg-3 font-semibold mt-1 flex items-center gap-2 flex-wrap">
                        <span>{checkinAgeLabel(k)}</span>
                        {needsUpdate(k, { objectiveStatus: objective.status, cycleStatus: cycle?.status }) && (
                          <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs update</span>
                        )}
                      </p>
                      <div className="mt-3 max-w-md"><ProgressBar value={pct} elapsed={p?.elapsed_pct} thin label={`Progress of ${k.title}`} /></div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                      <div className="text-left max-@xl:mr-auto @xl:text-right">
                        <p className="text-xs font-semibold text-fg">
                          {formatValue(k, k.current_value)} <span className="font-normal text-fg-3">/ {formatValue(k, k.target_value)}</span>
                        </p>
                        <p className="text-2xs text-fg-3 font-semibold">
                          {formatPct(pct)}{showRaw ? ` (${formatPct(raw)} raw)` : ''}
                        </p>
                      </div>
                      {k.canCheckin && !isArchived && !locked && (
                        <button type="button" className="ws-btn-primary" onClick={() => setCheckinFor(k)}>Check in</button>
                      )}
                      {canEditStructure && (
                        <MoreMenu quiet label={`More for ${k.title}`} items={[
                          { label: 'Edit key result', icon: Pencil, onClick: () => openKr(k) },
                          { label: 'Delete', icon: Trash2, onClick: () => removeKr(k), danger: true },
                        ]} />
                      )}
                    </div>
                  </div>
                  <button
                    type="button" aria-expanded={open}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-bold max-lg:-mb-2 max-lg:mt-1 max-lg:min-h-11 text-fg-3 hover:text-fg"
                    onClick={() => setExpanded((e) => ({ ...e, [k.id]: !e[k.id] }))}
                  >
                    {open ? <ChevronDown className="w-4 h-4" aria-hidden="true" /> : <ChevronRight className="w-4 h-4" aria-hidden="true" />}
                    Check-in history
                  </button>
                  {open && <div className="mt-2 pl-5"><CheckinHistory companyId={companyId} keyResult={k} refreshKey={historyKey} /></div>}
                </div>
              );
            })}
          </div>
        )}
        {canEditStructure && objective.keyResults.length > 0 && objective.keyResults.length < MAX_KEY_RESULTS && (
          <button type="button" className="ws-btn-secondary" onClick={() => openKr()}>
            <Plus className="w-4 h-4" aria-hidden="true" /><span>Add key result</span>
          </button>
        )}
      </section>}

      {view === 'work' && objective.work && <GoalWork work={objective.work} />}

      {view === 'support' && (
        <section aria-labelledby="child-heading" className="space-y-3">
          <h2 id="child-heading" className="text-sm font-semibold text-fg">
            Supported by <span className="font-normal text-fg-3">{objective.children.length}</span>
          </h2>
          <div className="ws-section divide-y divide-line">
            {objective.children.map((c) => (
              <Link key={c.id} to={`/okrs/${c.id}`} onClick={onGoal?.(c.id)} className="p-4 flex items-center justify-between gap-3 hover:bg-surface-2 transition">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-fg truncate">{c.title}</p>
                  <p className="text-2xs text-fg-3 font-semibold">{LEVEL_LABELS[c.level]}{c.owner?.name ? ` · ${c.owner.name}` : ''}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-fg-2">{formatPct(c.progress?.progress_pct ?? 0)}</span>
                  <HealthBadge health={c.progress?.health} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <CheckinModal
        isOpen={Boolean(checkinFor)} onClose={() => setCheckinFor(null)} companyId={companyId} keyResult={checkinFor}
        onSaved={async () => { setHistoryKey((n) => n + 1); await load(); }}
      />
      <KeyResultFormModal
        isOpen={krForm.open} onClose={() => setKrForm({ open: false, keyResult: null })} companyId={companyId}
        objectiveId={objective.id} goal={{ title: objective.title, owner_id: objective.owner_id, first: objective.keyResults.length === 0 }} keyResult={krForm.keyResult} members={lookups.members} onSaved={load}
      />
      <ObjectiveFormModal
        isOpen={showEdit} onClose={() => setShowEdit(false)} companyId={companyId} cycleId={objective.cycle_id} objective={objective}
        role={isSuperAdmin ? 'OWNER' : role} currentUserId={user?.id} members={lookups.members} departments={lookups.departments}
        candidateParents={cycleObjectives} onSaved={load}
      />
    </div>
  );
}
