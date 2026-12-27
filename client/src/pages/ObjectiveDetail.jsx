import EmptyState from '../components/EmptyState';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { ArrowLeft, Archive, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import useLive from '../hooks/useLive';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { withMemory } from '../services/memory';
import { okrApi, errorMessage } from '../services/okrApi';
import { LEVEL_LABELS, STATUS_LABELS, REPEATS, actionLabel, checkinAgeLabel, daysLeft, formatDate, formatValue, goalFigure, hasNoTarget, needText, needsUpdate, numberLine, rangeText, sourceLabel, targetText, valueText } from '../utils/okr';
import { offerUndo } from '../utils/undo';
import Avatar from '../components/ui/Avatar';
import MoreMenu from '../components/ui/MoreMenu';
import PageTitle from '../components/PageTitle';
import ProgressBar from '../components/okr/ProgressBar';
import HealthBadge from '../components/okr/HealthBadge';
import UpdateModal from '../components/okr/UpdateModal';
import EntryHistory from '../components/okr/EntryHistory';
import ShareModal from '../components/okr/ShareModal';
import CheckinHistory from '../components/okr/CheckinHistory';
import NumberFormModal from '../components/okr/NumberFormModal';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import GoalWork from '../components/okr/GoalWork';
import useLookups from '../components/okr/useLookups';
import { RouteSkeleton, SkeletonBody } from '../components/SkeletonLoader';

const MAX_KEY_RESULTS = 10;
const SPLIT = ['ENTRIES', 'TASKS_DONE', 'SALES'];

/** One goal. As a page of its own, or beside the list of goals: then `id` says which, and `onClose` and `onGoal` stay in the list. */
export default function ObjectiveDetail({ id, onClose, onGoal }) {
  const confirm = useConfirm();
  const params = useParams();
  const objectiveId = id || params.objectiveId;
  const beside = Boolean(id);
  const navigate = useNavigate();
  const { user, activeCompany } = useAuth();
  const { goalRole, isOwner } = usePermissions();
  const companyId = activeCompany?.id;

  const [objective, setObjective] = useState(null);
  const [others, setOthers] = useState([]); // goals this one could support
  const [state, setState] = useState({ loading: true, error: null, notFound: false });
  const [historyKey, setHistoryKey] = useState(0);
  const [updating, setUpdating] = useState(null);
  const [krForm, setKrForm] = useState({ open: false, keyResult: null });
  const [sharing, setSharing] = useState(null);
  const numbers = objective?.keyResults || [];
  const split = numbers.filter((k) => k.split > 0);
  const kept = numbers.filter((k) => k.source === 'ENTRIES' || k.source === 'CHECKIN');
  const views = [
    ...(numbers.length !== 1 ? [{ value: 'results', label: 'Numbers', count: numbers.length }] : []),
    ...(split.length ? [{ value: 'people', label: 'People', count: Math.max(...split.map((k) => k.shares.length)) }] : []),
    ...(kept.length ? [{ value: 'history', label: 'History' }] : []),
    ...(objective?.earlier?.length ? [{ value: 'earlier', label: 'Before' }] : []),
    ...(objective?.work ? [{ value: 'work', label: 'Work', count: objective.work.projectCount + objective.work.taskCount }] : []),
    ...(objective?.children.length ? [{ value: 'support', label: 'Supported by', count: objective.children.length }] : []),
  ];
  const [view, open] = useView(views);
  const [showEdit, setShowEdit] = useState(false);
  const lookups = useLookups(companyId);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!companyId) return;
    try {
      const res = await okrApi.getObjective(companyId, objectiveId);
      setObjective(res.objective);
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
  const isClosed = objective?.cycle?.status === 'CLOSED';
  const ownerOverride = isOwner;
  // The server is the authority; these only decide which buttons to draw.
  const canManage = Boolean(objective?.permissions?.canManage);
  const locked = isClosed && !ownerOverride;
  const canEditStructure = canManage && !locked && !isArchived;
  const canDelete = canManage && !locked && objective?.status === 'DRAFT' && objective.keyResults.length === 0 && objective.children.length === 0;

  const openEdit = () => {
    lookups.load();
    okrApi.listObjectives(companyId).then((r) => setOthers(r.objectives || [])).catch(() => {});
    setShowEdit(true);
  };
  const openShare = (keyResult) => { lookups.load(); setSharing(keyResult); };
  const update = (keyResult) => { if (canManage && keyResult.source === 'ENTRIES') lookups.load(); setUpdating(keyResult); };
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
    if (!(await confirm({ title: 'Delete this number?', message: `"${kr.title}" will be deleted. This cannot be undone.`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try { await okrApi.deleteKeyResult(companyId, kr.id); toast.success('Number deleted'); await load(); }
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
        <p className="ws-h mb-1">Something went wrong</p>
        <p className="text-xs text-fg-3 mb-4">{state.error}</p>
        <button type="button" className="ws-btn-secondary" onClick={() => { setState({ loading: true, error: null, notFound: false }); load(); }}>Try again</button>
      </div>
    );
  }

  const p = objective.progress;
  const only = numbers.length === 1 ? numbers[0] : null;
  const canUpdate = (k) => (k.canCheckin || k.canAdd) && !isArchived && !locked && !(objective.over && k.source !== 'ENTRIES');
  const mine = only?.shares.find((x) => x.user_id === user?.id);
  const manage = (k) => canEditStructure && [
    { label: 'Change the number', icon: Pencil, onClick: () => openKr(k) },
    SPLIT.includes(k.source) && objective.level !== 'INDIVIDUAL' && { label: 'Split between people', icon: UsersRound, onClick: () => openShare(k) },
  ];
  return (
    <div className={`@container w-full space-y-6 ${beside ? '' : 'max-w-5xl px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8'}`}>
      {!beside && <Link to="/okrs" className="max-lg:hidden inline-flex items-center gap-1.5 text-xs font-bold text-fg-3 hover:text-fg">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> All goals
      </Link>}

      {(isArchived || isClosed) && (
        <div className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-fg-2" role="status">
          {isArchived ? 'This goal is archived and read-only.' : 'This goal is over.'}
          {isClosed && !ownerOverride ? ' Changes are limited to Owners.' : ''}
        </div>
      )}

      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {objective.parent && (
              <Link to={`/okrs/${objective.parent.id}`} onClick={onGoal?.(objective.parent.id)} className="text-sm text-fg-3 hover:text-fg block mb-1 truncate">
                Supports: {objective.parent.title}
              </Link>
            )}
            {beside ? <h3 className="break-words text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{objective.title}</h3> : <PageTitle>{objective.title}</PageTitle>}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="ws-badge ws-badge-gray">{LEVEL_LABELS[objective.level]}</span>
              {objective.status !== 'ACTIVE' && <span className="ws-badge ws-badge-gray">{STATUS_LABELS[objective.status]}</span>}
              {!hasNoTarget(objective) && <HealthBadge health={p?.health} />}
              {objective.health_override && <span className="text-xs text-fg-3">set by hand</span>}
            </div>
          </div>
          {canManage && (
            <div className="flex shrink-0 items-center gap-2">
              {isArchived && !locked && <button type="button" className="ws-btn-secondary" onClick={restore}>Restore</button>}
              <MoreMenu label="More for this goal" items={[
                !isArchived && canEditStructure && { label: 'Edit goal', icon: Pencil, onClick: openEdit },
                ...(only && manage(only) ? manage(only) : []),
                only && canEditStructure && { label: 'Add another number', icon: Plus, onClick: () => openKr() },
                !isArchived && !locked && { label: 'Archive', icon: Archive, onClick: archive },
                canDelete && { label: 'Delete', icon: Trash2, onClick: remove, danger: true },
              ]} />
            </div>
          )}
        </div>

        <div className={beside ? '' : 'ws-section p-4 sm:p-5'}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="ws-big break-words">{only && only.type !== 'BINARY' && only.source !== 'WORK' ? valueText(only) : goalFigure(objective)}</p>
              {only && <p className="mt-2 text-sm text-fg-2">{only.type === 'BINARY' ? valueText(only) : only.source === 'WORK' ? 'of its work is done' : hasNoTarget(objective) ? 'is what you added' : only.aim === 'REACH' ? `${targetText(only)}, ${Math.round(p.progress_pct)}%${only.mine_only ? '. This is your part.' : ''}` : `It should be ${targetText(only)}`}</p>}
            </div>
            {only && canUpdate(only) && <button type="button" className="ws-btn-primary shrink-0" onClick={() => update(only)}>{actionLabel(only)}</button>}
          </div>
          {!hasNoTarget(objective) && <div className="mt-4"><ProgressBar value={p.progress_pct} elapsed={objective.over ? null : p.elapsed_pct} health={p.health} label="Goal progress" /></div>}
          {only && needText(only) && (
            <p className="mt-4 text-sm text-fg-2">
              You now need <span className="font-medium text-fg">{needText(only)}</span> to get there.{only.progress.forecast !== null && ` If it goes on like this, it ends at ${formatValue(only, Math.round(only.progress.forecast))}.`}
            </p>
          )}
          {mine && !only.mine_only && <p className="mt-2 text-sm text-fg-2">{mine.target === null ? `You added ${formatValue(only, mine.value)}.` : `Your part: ${formatValue(only, mine.value)} of ${formatValue(only, mine.target)}${mine.need_per_day ? `, ${needText(only, mine.need_per_day)} from now on` : ''}.`}</p>}
          <p className="mt-4 flex items-center gap-2 text-xs text-fg-3">
            {objective.owner && <Avatar name={objective.owner.name} src={objective.owner.avatar_url} size="xs" />}
            <span>{[objective.owner?.name || 'No owner', objective.repeats ? REPEATS[objective.repeats].every : null, objective.period && rangeText(objective.period), daysLeft(objective.period)].filter(Boolean).join(' · ')}</span>
          </p>
          {only && only.source !== 'ENTRIES' && <p className="mt-1.5 text-xs text-fg-3">{only.source === 'CHECKIN' ? checkinAgeLabel(only) : `${sourceLabel(only)}${only.task_word ? ` with "${only.task_word}" in the name` : ''}. The app counts this by itself.`}{needsUpdate(only, objective) && <span className="ws-badge ws-badge-amber ml-2">Needs an update</span>}</p>}
        </div>

        {objective.description && <p className="text-sm text-fg-2 whitespace-pre-wrap break-words">{objective.description}</p>}
      </div>

      <PageTabs views={views} view={view} onChange={open} />

      {view === 'results' && <section aria-label="Numbers" className="space-y-3">
        {numbers.length === 0 ? (
          <EmptyState scene="goals" title="How will you know it is done?" description={canEditStructure ? 'This goal stays at 0% until it has a number to follow.' : 'This goal has no number yet.'} action={canEditStructure && <button type="button" className="ws-btn-primary" onClick={() => openKr()}>Add a number</button>} />
        ) : (
          <ul className="ws-section divide-y divide-line">
            {numbers.map((k) => (
              <li key={k.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium leading-snug text-fg break-words">{k.title}</p>
                  <p className="mt-0.5 text-xs text-fg-3">{[numberLine(k), needText(k), k.owner?.name, k.due_date && `due ${formatDate(k.due_date)}`, Number(k.weight) !== 1 && `counts ${Number(k.weight)}`].filter(Boolean).join(' · ')}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-3">{k.source === 'CHECKIN' ? checkinAgeLabel(k) : sourceLabel(k)}{needsUpdate(k, objective) && <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs an update</span>}</p>
                  <div className="mt-3 max-w-md"><ProgressBar value={k.progress.progress_pct} elapsed={k.aim === 'REACH' && !objective.over ? p.elapsed_pct : null} health={k.progress.health} thin label={`Progress of ${k.title}`} /></div>
                </div>
                {canUpdate(k) && <button type="button" className="ws-btn-secondary shrink-0" onClick={() => update(k)}>{actionLabel(k)}</button>}
                {canEditStructure && <MoreMenu quiet label={`More for ${k.title}`} items={[...manage(k), { label: 'Delete', icon: Trash2, onClick: () => removeKr(k), danger: true }]} />}
              </li>
            ))}
          </ul>
        )}
        {canEditStructure && numbers.length > 0 && numbers.length < MAX_KEY_RESULTS && (
          <button type="button" className="ws-btn-secondary" onClick={() => openKr()}><Plus className="w-4 h-4" aria-hidden="true" /><span>Add a number</span></button>
        )}
      </section>}

      {view === 'people' && split.map((k) => (
        <section key={k.id} aria-label={`People, ${k.title}`} className="ws-section">
          {numbers.length > 1 && <h2 className="ws-h px-4 pt-4 sm:px-5">{k.title}</h2>}
          <ul className="divide-y divide-line">
            {[...k.shares].sort((a, b) => b.value - a.value).map((x) => (
              <li key={x.user_id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <Avatar name={x.person?.name || '?'} src={x.person?.avatar_url} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-3"><span className="truncate text-base font-medium text-fg">{x.person?.name || 'Member'}</span><span className="shrink-0 text-sm text-fg">{formatValue(k, x.value)}{x.target !== null && <span className="text-fg-3"> of {formatValue(k, x.target)}</span>}</span></p>
                  {x.target !== null && <div className="mt-2"><ProgressBar value={x.progress_pct} elapsed={objective.over ? null : p.elapsed_pct} health={x.health} thin label={`Part of ${x.person?.name || 'a member'}`} /></div>}
                  {x.need_per_day && <p className="mt-1.5 text-xs text-fg-3">{needText(k, x.need_per_day)} from now on</p>}
                </div>
              </li>
            ))}
          </ul>
          {k.shares.length < k.split && <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">You see your own part. {objective.owner?.name || 'The owner'} sees everyone's.</p>}
        </section>
      ))}

      {view === 'history' && kept.map((k) => (
        <section key={k.id} aria-label={`History, ${k.title}`} className="ws-section">
          {numbers.length > 1 && <h2 className="ws-h px-4 pt-4 sm:px-5">{k.title}</h2>}
          {k.source === 'ENTRIES' ? <EntryHistory companyId={companyId} keyResult={k} onChanged={() => load({ quiet: true })} /> : <CheckinHistory companyId={companyId} keyResult={k} refreshKey={historyKey} />}
        </section>
      ))}

      {view === 'earlier' && (
        <section aria-label="Before" className="ws-section">
          <ul className="divide-y divide-line">
            {objective.earlier.map((e) => (
              <li key={e.start} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-fg">{rangeText(e)}</span>
                  <span className="block text-xs text-fg-3">{valueText(numbers[0], e.value)}{e.value !== null && `${numbers[0].aim === 'REACH' ? ' ' : ', '}${targetText(numbers[0], e.target)}`}</span>
                </span>
                {e.met !== null && <span className={`ws-badge shrink-0 ${e.met ? 'ws-badge-green' : 'ws-badge-gray'}`}>{e.met ? 'Reached' : 'Not reached'}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === 'work' && objective.work && <GoalWork work={objective.work} counts={numbers.some((k) => k.source === 'WORK')} />}

      {view === 'support' && (
        <section aria-labelledby="child-heading" className="space-y-3">
          <h2 id="child-heading" className="ws-h">
            Supported by <span className="font-normal text-fg-3">{objective.children.length}</span>
          </h2>
          <div className="ws-section divide-y divide-line">
            {objective.children.map((c) => (
              <Link key={c.id} to={`/okrs/${c.id}`} onClick={onGoal?.(c.id)} className="p-4 flex items-center justify-between gap-3 hover:bg-surface-2 transition">
                <div className="min-w-0">
                  <p className="text-base font-medium text-fg truncate">{c.title}</p>
                  <p className="text-2xs text-fg-3 font-semibold">{LEVEL_LABELS[c.level]}{c.owner?.name ? ` · ${c.owner.name}` : ''}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-medium text-fg-2">{Math.round(c.progress?.progress_pct ?? 0)}%</span>
                  <HealthBadge health={c.progress?.health} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <UpdateModal
        keyResult={updating} onClose={() => setUpdating(null)} companyId={companyId} members={canManage ? lookups.members.filter((m) => m.id !== user?.id) : []}
        onSaved={async () => { setHistoryKey((n) => n + 1); await load({ quiet: true }); }}
      />
      <ShareModal isOpen={Boolean(sharing)} onClose={() => setSharing(null)} companyId={companyId} keyResult={sharing} members={objective.level === 'DEPARTMENT' ? lookups.members.filter((m) => m.department_id === objective.department_id || sharing?.shares.some((x) => x.user_id === m.id)) : lookups.members} onSaved={() => load({ quiet: true })} />
      <NumberFormModal isOpen={krForm.open} onClose={() => setKrForm({ open: false, keyResult: null })} companyId={companyId} goal={objective} keyResult={krForm.keyResult} members={lookups.members} onSaved={load} />
      <ObjectiveFormModal
        isOpen={showEdit} onClose={() => setShowEdit(false)} companyId={companyId} objective={objective}
        role={goalRole} currentUserId={user?.id} members={lookups.members} departments={lookups.departments}
        candidateParents={others} onSaved={load}
      />
    </div>
  );
}
