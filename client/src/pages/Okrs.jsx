import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ListChecks, Plus } from 'lucide-react';
import MoreMenu from '../components/ui/MoreMenu';
import Filters, { FilterField } from '../components/ui/Filters';
import useBeside from '../hooks/useBeside';
import SidePanel from '../components/ui/SidePanel';
import ObjectiveDetail from './ObjectiveDetail';
import PageHeader from '../components/PageHeader';
import GoalMap from '../components/okr/GoalMap';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useLoad from '../hooks/useLoad';
import { okrApi } from '../services/okrApi';
import { LEVELS, LEVEL_LABELS, actionLabel, healthMeta, isPast, myLine, needsUpdate } from '../utils/okr';
import { useIsPhone } from '../hooks/useIsPhone';
import { SkeletonBody } from '../components/SkeletonLoader';
import { EmptyState } from '../components/okr/ObjectiveCard';
import PaceBoard from '../components/okr/PaceBoard';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import ObjectiveFormModal from '../components/okr/ObjectiveFormModal';
import UpdateModal from '../components/okr/UpdateModal';
import LoadFailed from '../components/LoadFailed';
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
const TIMES = [{ value: 'NOW', label: 'Now' }, { value: 'PAST', label: 'Past' }];
const AREAS = ['okrs', 'tasks', 'departments'];
const LAYOUTS = [{ value: 'LIST', label: 'List' }, { value: 'MAP', label: 'Map' }];

export default function Okrs() {
  const { user, activeCompany } = useAuth();
  const { goalRole, mayAll, canCreateGoals } = usePermissions();
  const companyId = activeCompany?.id;

  const [view, setView] = useState('ALL'); // ALL | MINE
  const [time, setTime] = useState('NOW');
  const [level, setLevel] = useState('ALL');
  const isPhone = useIsPhone();
  const [health, setHealth] = useState(null); // phones: the overview filters the list by health
  const [data, setData] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [updating, setUpdating] = useState(null);
  const lookups = useLookups(companyId);
  const location = useLocation();
  const navigate = useNavigate();
  const beside = useBeside('goal');
  // The list shows alignment and pace together; the map is the second view. The choice is remembered.
  const [layout, setLayout] = useState(() => localStorage.getItem('ws_goal_layout') || 'LIST');
  const chooseLayout = (next) => { setLayout(next); localStorage.setItem('ws_goal_layout', next); };

  const load = useCallback(async () => {
    const [all, mine] = await Promise.all([okrApi.listObjectives(companyId), okrApi.getMine(companyId)]);
    return () => setData({ objectives: all.objectives || [], truncated: Boolean(all.truncated), mine: { objectives: mine.objectives || [], keyResults: mine.keyResults || [] } });
  }, [companyId]);
  const { failed, reload } = useLoad(load, AREAS);
  const all = data?.objectives;
  const objectives = useMemo(() => (all || []).filter((o) => isPast(o) === (time === 'PAST')), [all, time]);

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
  const showMap = view === 'ALL' && layout === 'MAP';

  // "Create a goal" from the top bar, Home or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create) return;
    if (canCreateGoals) openCreate();
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (beside.id && !beside.wide) return <Navigate to={`/okrs/${beside.id}`} replace />;

  const chosen = [time === 'PAST' && 'Past', layout === 'LIST' && level !== 'ALL' && LEVEL_LABELS[level]].filter(Boolean).join(', ');
  const ready = mayAll('GOALS_COMPANY');

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Goals"
        description="What the company, each team and each person want to reach."
        more={ready && <MoreMenu items={[{ label: 'Ready-made goals', icon: ListChecks, onClick: () => navigate('/setup/ready') }]} />}
        actions={canCreateGoals && (
          <button type="button" className="ws-btn-primary max-lg:hidden" onClick={openCreate}>
            <Plus className="w-4 h-4" aria-hidden="true" /><span>New goal</span>
          </button>
        )}
      />

      {all?.length > 0 && (
        <div className="flex items-center gap-2">
          <Segmented label="Whose goals" value={view} onChange={setView} options={WHOSE} />
          {!isPhone && view === 'ALL' && <Segmented label="Layout" value={layout} onChange={chooseLayout} options={LAYOUTS} />}
          {view === 'ALL' && (
            <Filters active={chosen} onClear={() => { setTime('NOW'); setLevel('ALL'); }}>
              <FilterField label="Time"><Segmented label="Time" value={time} onChange={setTime} options={TIMES} className="!flex" /></FilterField>
              {layout === 'LIST' && (
                <FilterField label="Whose">
                  <select aria-label="Level" className="ws-input" value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="ALL">All goals</option>
                    {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l]}</option>)}
                  </select>
                </FilterField>
              )}
              {isPhone && <FilterField label="Show as"><Segmented label="Layout" value={layout} onChange={chooseLayout} options={LAYOUTS} className="!flex" /></FilterField>}
            </Filters>
          )}
        </div>
      )}

      {view === 'ALL' && visibleGoals.ordered.length > 1 && (
        <Overview
          segments={[...HEALTH_KEYS, 'NONE'].map((key) => ({
            key, label: healthMeta(key).label, bar: key === 'NONE' ? 'bg-fg-3' : healthMeta(key).bar, value: healthCount(key),
          }))}
          selected={layout === 'LIST' ? health : null}
          onSelect={layout === 'LIST' ? setHealth : undefined}
        />
      )}

      {failed ? <LoadFailed onRetry={reload} /> : !data ? <SkeletonBody overview /> : all.length === 0 ? (
        <EmptyState
          title="No goals yet"
          body={canCreateGoals ? 'A goal is a number with a date. The app counts, and tells you what is needed each day to get there.' : 'Goals set for your company and team appear here.'}
        >
          <span className="flex flex-wrap justify-center gap-2">
            {ready && <Link to="/setup/ready" className="ws-btn-primary">Choose ready-made goals</Link>}
            {canCreateGoals && <button type="button" className={ready ? 'ws-btn-secondary' : 'ws-btn-primary'} onClick={openCreate}>{ready ? 'Make your own' : 'New goal'}</button>}
          </span>
        </EmptyState>
      ) : view === 'MINE' ? (
        <MineView mine={data.mine} beside={beside} onUpdate={setUpdating} />
      ) : listed.ordered.length === 0 ? (
        <EmptyState title={time === 'PAST' ? 'Nothing is over yet' : level === 'ALL' ? 'No goals running now' : `No ${LEVEL_LABELS[level].toLowerCase()} goals`} body={time === 'PAST' ? 'Goals move here when their last day has passed.' : 'Goals that are over are under Past, in the filter.'} />
      ) : (
        <>
          {showMap ? <GoalMap key={time} objectives={objectives} companyName={activeCompany?.name} /> : (
            <section className="ws-section overflow-hidden" aria-label="Goals"><PaceBoard goals={listed.ordered} depths={listed.depths} detail beside={beside} /></section>
          )}
          {data.truncated && <p className="text-xs text-fg-3">Showing the first 500 goals.</p>}
        </>
      )}

      {beside.id && (
        <SidePanel title="Goal" to={`/okrs/${beside.id}`} onClose={beside.close}>
          <ObjectiveDetail key={beside.id} id={beside.id} onClose={beside.close} onGoal={beside.onLink} />
        </SidePanel>
      )}

      <ObjectiveFormModal
        isOpen={showForm} onClose={() => setShowForm(false)} companyId={companyId}
        role={goalRole} currentUserId={user?.id}
        members={lookups.members} departments={lookups.departments} candidateParents={all}
        onSaved={reload}
      />
      <UpdateModal keyResult={updating} onClose={() => setUpdating(null)} companyId={companyId} onSaved={reload} />
    </div>
  );
}

function MineView({ mine, beside, onUpdate }) {
  if (mine.objectives.length === 0 && mine.keyResults.length === 0) {
    return <EmptyState title="Nothing is yours yet" body="Goals you own and your part of other goals appear here." />;
  }
  return (
    <div className="space-y-3 lg:space-y-4">
      {mine.keyResults.length > 0 && (
        <section aria-labelledby="mine-kr" className="ws-section">
          <h2 id="mine-kr" className="ws-h px-4 pb-2 pt-4 sm:px-5 sm:pt-5">My numbers</h2>
          <ul className="divide-y divide-line">
            {mine.keyResults.map((k) => (
              <li key={k.id} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                <Link to={`/okrs/${k.objective.id}`} className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate text-base font-medium text-fg">{k.title}</span>{needsUpdate(k, k.objective) && <span className="ws-badge ws-badge-amber whitespace-nowrap">Needs an update</span>}</span>
                  <span className="mt-0.5 block text-xs text-fg-3">{myLine(k)}</span>
                  <span className="mt-2.5 block max-w-md"><ProgressBar value={(k.share?.target ? k.share : k.progress).progress_pct} elapsed={k.aim === 'REACH' ? k.elapsed_pct : null} health={(k.share?.target ? k.share : k.progress).health} thin label={`Progress of ${k.title}`} /></span>
                </Link>
                {(k.canAdd || k.canCheckin) && <button type="button" className="ws-btn-secondary shrink-0" onClick={() => onUpdate(k)}>{actionLabel(k)}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {mine.objectives.length > 0 && (
        <section aria-labelledby="mine-obj" className="ws-section overflow-hidden">
          <h2 id="mine-obj" className="ws-h px-4 pb-2 pt-4 sm:px-5 sm:pt-5">Goals I own</h2>
          {/* /me returns only the caller's own goals and no owner profile, so label them "You". */}
          <PaceBoard goals={mine.objectives.map((o) => ({ ...o, owner: { name: 'You' } }))} detail beside={beside} />
        </section>
      )}
    </div>
  );
}
