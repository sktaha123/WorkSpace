import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { ArrowLeft, Plus, ChevronDown, ChevronRight, Pencil, Archive, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { okrApi, errorMessage } from '../services/okrApi';
import { LEVEL_LABELS, STATUS_LABELS, KR_TYPE_LABELS, formatPct, formatValue, formatDate, checkinAgeLabel, needsUpdate } from '../utils/okr';
import ProgressBar from '../components/okr/ProgressBar';
import HealthBadge from '../components/okr/HealthBadge';
import CheckinModal from '../components/okr/CheckinModal';
import CheckinHistory from '../components/okr/CheckinHistory';
import KeyResultFormModal from '../components/okr/KeyResultFormModal';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import useLookups from '../components/okr/useLookups';
import { PageSkeleton } from '../components/SkeletonLoader';

const MAX_KEY_RESULTS = 10;

export default function ObjectiveDetail() {
  const confirm = useConfirm();
  const { objectiveId } = useParams();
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
  const [showEdit, setShowEdit] = useState(false);
  const lookups = useLookups(companyId);

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      const [res, cycles] = await Promise.all([okrApi.getObjective(companyId, objectiveId), okrApi.listCycles(companyId)]);
      setObjective(res.objective);
      setCycle((cycles.cycles || []).find((c) => c.id === res.objective.cycle_id) || null);
      setState({ loading: false, error: null, notFound: false });
    } catch (err) {
      if (err.response?.status === 404) setState({ loading: false, error: null, notFound: true });
      else setState({ loading: false, error: errorMessage(err, 'Could not load this objective.'), notFound: false });
    }
  }, [companyId, objectiveId]);

  useEffect(() => {
    setState({ loading: true, error: null, notFound: false });
    load();
  }, [load]);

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
    if (!(await confirm({ title: 'Archive this objective?', message: 'It becomes read-only and can be restored later.', confirmLabel: 'Archive' }))) return;
    try { await okrApi.archiveObjective(companyId, objective.id); toast.success('Objective archived.'); await load(); }
    catch (err) { toast.error(errorMessage(err, 'Could not archive.')); }
  };
  const restore = async () => {
    try { await okrApi.updateObjective(companyId, objective.id, { status: 'ACTIVE' }); toast.success('Objective restored.'); await load(); }
    catch (err) { toast.error(errorMessage(err, 'Could not restore.')); }
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this draft objective?', message: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try { await okrApi.deleteObjective(companyId, objective.id); toast.success('Objective deleted.'); navigate('/okrs'); }
    catch (err) { toast.error(errorMessage(err, 'Could not delete.')); }
  };
  const removeKr = async (kr) => {
    if (!(await confirm({ title: 'Delete this key result?', message: `"${kr.title}" will be deleted. This cannot be undone.`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try { await okrApi.deleteKeyResult(companyId, kr.id); toast.success('Key result deleted.'); await load(); }
    catch (err) { toast.error(errorMessage(err, 'Could not delete.')); }
  };

  if (state.loading) return <div className="px-4 sm:px-6 lg:px-8 py-6"><PageSkeleton /></div>;
  if (state.notFound) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-10 text-center">
        <p className="text-base font-extrabold text-slate-900 mb-1">Objective not found</p>
        <p className="text-xs text-slate-500 mb-4">It may have been deleted, or it belongs to another company.</p>
        <Link to="/okrs" className="ws-btn-secondary">Back to OKRs</Link>
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-10 text-center" role="alert">
        <p className="text-sm font-bold text-slate-900 mb-1">Something went wrong</p>
        <p className="text-xs text-slate-500 mb-4">{state.error}</p>
        <button type="button" className="ws-btn-secondary" onClick={load}>Try again</button>
      </div>
    );
  }

  const p = objective.progress;
  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      <Link to="/okrs" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> All OKRs
      </Link>

      {(isArchived || isClosed) && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600" role="status">
          {isArchived ? 'This objective is archived and read-only.' : 'This cycle is closed.'}
          {isClosed && !ownerOverride ? ' Changes are limited to Owners.' : ''}
        </div>
      )}

      <div className="ws-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            {objective.parent && (
              <Link to={`/okrs/${objective.parent.id}`} className="text-xs font-bold text-slate-500 hover:text-slate-900 block mb-1 truncate">
                Supports: {objective.parent.title}
              </Link>
            )}
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight break-words">{objective.title}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="ws-badge ws-badge-gray">{LEVEL_LABELS[objective.level]}</span>
              {objective.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[objective.status]}</span>}
              <HealthBadge health={p?.health} />
              {objective.health_override && <span className="text-[11px] text-slate-400 font-semibold">set manually</span>}
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isArchived ? (
                !locked && <button type="button" className="ws-btn-secondary" onClick={restore}>Restore</button>
              ) : (
                <>
                  {canEditStructure && (
                    <button type="button" className="ws-btn-secondary" onClick={openEdit}>
                      <Pencil className="w-4 h-4" aria-hidden="true" /><span>Edit</span>
                    </button>
                  )}
                  {!locked && (
                    <button type="button" className="ws-btn-secondary" onClick={archive}>
                      <Archive className="w-4 h-4" aria-hidden="true" /><span>Archive</span>
                    </button>
                  )}
                </>
              )}
              {canDelete && (
                <button type="button" className="ws-btn-secondary" onClick={remove}>
                  <Trash2 className="w-4 h-4" aria-hidden="true" /><span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>{formatPct(p?.progress_pct ?? 0)} complete</span>
            {p && <span className="text-slate-500">{formatPct(p.elapsed_pct)} of the cycle has passed</span>}
          </div>
          <ProgressBar value={p?.progress_pct ?? 0} elapsed={p?.elapsed_pct} health={p?.health} label="Objective progress" />
        </div>

        {objective.description && <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">{objective.description}</p>}

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div><dt className="text-slate-400 font-bold">Owner</dt><dd className="font-bold text-slate-800 mt-0.5">{objective.owner?.name || 'None'}</dd></div>
          <div><dt className="text-slate-400 font-bold">Cycle</dt><dd className="font-bold text-slate-800 mt-0.5">{cycle?.name || ''}</dd></div>
          <div><dt className="text-slate-400 font-bold">Starts</dt><dd className="font-bold text-slate-800 mt-0.5">{formatDate(cycle?.start_date)}</dd></div>
          <div><dt className="text-slate-400 font-bold">Ends</dt><dd className="font-bold text-slate-800 mt-0.5">{formatDate(cycle?.end_date)}</dd></div>
        </dl>
      </div>

      <section aria-labelledby="kr-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="kr-heading" className="text-sm font-extrabold text-slate-900">
            Key results <span className="text-slate-400 font-bold">{objective.keyResults.length}</span>
          </h2>
          {canEditStructure && objective.keyResults.length < MAX_KEY_RESULTS && (
            <button type="button" className="ws-btn-secondary" onClick={() => openKr()}>
              <Plus className="w-4 h-4" aria-hidden="true" /><span>Add key result</span>
            </button>
          )}
        </div>

        {objective.keyResults.length === 0 ? (
          <div className="ws-card p-8 text-center border-dashed">
            <p className="text-sm font-bold text-slate-900 mb-1">No key results yet</p>
            <p className="text-xs text-slate-500">
              {canEditStructure ? 'Add the measurable results that show this objective is achieved.' : 'Key results will appear here once they are added.'}
            </p>
          </div>
        ) : (
          <div className="ws-card divide-y divide-slate-100">
            {objective.keyResults.map((k) => {
              const open = Boolean(expanded[k.id]);
              const pct = k.progress?.progress_pct ?? 0;
              const raw = k.progress?.achieved_pct;
              const showRaw = raw !== undefined && raw !== null && (Number(raw) > 100 || Number(raw) < 0);
              return (
                <div key={k.id} className="p-4">
                  <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 break-words">{k.title}</p>
                      <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                        {KR_TYPE_LABELS[k.type]} · weight {k.weight}
                        {k.owner?.name ? ` · ${k.owner.name}` : ''}
                        {k.due_date ? ` · due ${formatDate(k.due_date)}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 font-semibold mt-1 flex items-center gap-2 flex-wrap">
                        <span>{checkinAgeLabel(k)}</span>
                        {needsUpdate(k, { objectiveStatus: objective.status, cycleStatus: cycle?.status }) && (
                          <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs update</span>
                        )}
                      </p>
                      <div className="mt-2 max-w-md"><ProgressBar value={pct} thin label={`Progress of ${k.title}`} /></div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                      <div className="text-left md:text-right">
                        <p className="text-xs font-extrabold text-slate-800">
                          {formatValue(k, k.current_value)} <span className="text-slate-400 font-bold">/ {formatValue(k, k.target_value)}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 font-semibold">
                          {formatPct(pct)}{showRaw ? ` (${formatPct(raw)} raw)` : ''}
                        </p>
                      </div>
                      {k.canCheckin && !isArchived && !locked && (
                        <button type="button" className="ws-btn-primary" onClick={() => setCheckinFor(k)}>Check in</button>
                      )}
                      {canEditStructure && (
                        <button type="button" className="ws-btn-secondary" onClick={() => openKr(k)} aria-label={`Edit ${k.title}`}>
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      {canEditStructure && (
                        <button type="button" className="ws-btn-secondary" onClick={() => removeKr(k)} aria-label={`Delete ${k.title}`}>
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button" aria-expanded={open}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"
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
      </section>

      {objective.children.length > 0 && (
        <section aria-labelledby="child-heading" className="space-y-3">
          <h2 id="child-heading" className="text-sm font-extrabold text-slate-900">
            Supported by <span className="text-slate-400 font-bold">{objective.children.length}</span>
          </h2>
          <div className="ws-card divide-y divide-slate-100">
            {objective.children.map((c) => (
              <Link key={c.id} to={`/okrs/${c.id}`} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{c.title}</p>
                  <p className="text-[11px] text-slate-400 font-semibold">{LEVEL_LABELS[c.level]}{c.owner?.name ? ` · ${c.owner.name}` : ''}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-600">{formatPct(c.progress?.progress_pct ?? 0)}</span>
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
        objectiveId={objective.id} keyResult={krForm.keyResult} members={lookups.members} onSaved={load}
      />
      <ObjectiveFormModal
        isOpen={showEdit} onClose={() => setShowEdit(false)} companyId={companyId} cycleId={objective.cycle_id} objective={objective}
        role={isSuperAdmin ? 'OWNER' : role} currentUserId={user?.id} members={lookups.members} departments={lookups.departments}
        candidateParents={cycleObjectives} onSaved={load}
      />
    </div>
  );
}
