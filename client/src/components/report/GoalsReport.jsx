import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useLoad from '../../hooks/useLoad';
import { okrApi } from '../../services/okrApi';
import { HEALTH, healthMeta, needsUpdate, pickDefaultCycle } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import PaceBoard from '../okr/PaceBoard';
import Ring from '../ui/Ring';
import Segmented from '../ui/Segmented';
import EmptyState from '../EmptyState';
import LoadFailed from '../LoadFailed';
import { SkeletonBody } from '../SkeletonLoader';

const KEY = 'ws_goals_chart';
const KINDS = [{ value: 'rings', label: 'Rings' }, { value: 'bars', label: 'Bars' }];
const savedKind = () => { try { return localStorage.getItem(KEY) === 'bars' ? 'bars' : 'rings'; } catch { return 'rings'; } };
const COLORS = { ON_TRACK: 'var(--ws-ok)', AT_RISK: 'var(--ws-warn)', OFF_TRACK: 'var(--ws-bad)' };
const WORST_FIRST = ['OFF_TRACK', 'AT_RISK', 'ON_TRACK'];
const MOST = 12;

const rank = (goal) => { const i = WORST_FIRST.indexOf(goal.progress?.health); return i < 0 ? WORST_FIRST.length : i; };
const goals = (n) => `${n} ${n === 1 ? 'goal' : 'goals'}`;

/** The sentence that answers "how are the goals going?" */
function headlineFor(list) {
  const count = (health) => list.filter((g) => g.progress?.health === health).length;
  const off = count('OFF_TRACK');
  const risk = count('AT_RISK');
  const on = count('ON_TRACK');
  if (off + risk > 0) return `${goals(off + risk)} ${off + risk === 1 ? 'needs' : 'need'} attention`;
  if (on === 0) return 'No progress to show yet';
  if (on < list.length) return `${goals(on)} on track`;
  return on === 1 ? 'The goal is on track' : `All ${on} goals are on track`;
}

function GoalRing({ goal, today }) {
  const pct = Math.round(Math.max(0, Math.min(100, Number(goal.progress?.progress_pct) || 0)));
  const health = healthMeta(goal.progress?.health);
  const unmeasured = !goal.progress?.key_result_count;
  return (
    <li>
      <Link to={`/okrs/${goal.id}`} className="flex flex-col items-center text-center transition-opacity hover:opacity-75">
        <Ring
          parts={[{ key: 'done', value: pct, color: COLORS[goal.progress?.health] || 'var(--ws-fg-3)' }]} total={100} today={today} width={8} className="h-28 w-28"
          label={`${pct}% done${today === null ? '' : `, ${Math.round(today)}% of the time gone`}`}
        >
          <span className="text-2xl font-semibold leading-none tracking-tight text-fg">{pct}%</span>
        </Ring>
        <span className="mt-3 line-clamp-2 text-sm font-medium text-fg">{goal.title}</span>
        <span className={`mt-0.5 text-xs ${unmeasured ? 'text-fg-3' : health.text}`}>{unmeasured ? 'No key results yet' : health.label}</span>
      </Link>
    </li>
  );
}

/** The goals of the current cycle, the ones in trouble first, each against how much of the time is gone. */
export default function GoalsReport() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  const [data, setData] = useState(null);
  const [kind, setKind] = useState(savedKind);

  const load = useCallback(async () => {
    const { cycles = [] } = await okrApi.listCycles(companyId);
    const cycle = cycles.find((c) => c.id === pickDefaultCycle(cycles)) || null;
    if (!cycle) return () => setData({ cycle: null, list: [], waiting: 0 });
    const [all, mine] = await Promise.all([
      okrApi.listObjectives(companyId, { cycle: cycle.id }),
      okrApi.getMine(companyId, { cycle: cycle.id }),
    ]);
    const list = (all.objectives || []).filter((o) => o.status === 'ACTIVE').sort((a, b) => rank(a) - rank(b));
    const waiting = (mine.keyResults || []).filter((k) => needsUpdate(k, { objectiveStatus: k.objective?.status, cycleStatus: cycle.status })).length;
    return () => setData({ cycle, list, waiting });
  }, [companyId]);
  const { failed, reload } = useLoad(load, ['okrs']);

  const choose = (value) => {
    setKind(value);
    try { localStorage.setItem(KEY, value); } catch { /* private mode: lasts for this visit only */ }
  };

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!data) return <SkeletonBody shape="cards" />;
  const { cycle, list, waiting } = data;
  if (list.length === 0) {
    return (
      <EmptyState
        title={cycle ? 'No goals running' : 'No goal cycle yet'}
        description={cycle ? `Active goals in ${cycle.name} show here.` : 'Goals show here once a cycle has started.'}
        action={<Link to="/okrs" className="ws-btn-secondary">Open Goals</Link>}
      />
    );
  }

  const timing = cycleTiming(cycle);
  const counts = [...Object.keys(HEALTH), null].map((health) => ({
    key: health || 'NONE', label: health ? HEALTH[health].label : 'No key results yet', color: COLORS[health] || 'var(--ws-line-strong)',
    value: list.filter((g) => (health ? g.progress?.health === health : !HEALTH[g.progress?.health])).length,
  })).filter((c) => c.value > 0);
  const shown = list.slice(0, MOST);

  return (
    <div className="space-y-6">
      <section aria-label="Goals overview">
        <p className="text-2xl font-semibold tracking-tight text-fg">{headlineFor(list)}</p>
        <p className="mt-1 text-sm text-fg-3">{cycle.name}{timing ? `, ${timing.text.toLowerCase()}` : ''}</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-fg-3">
          {counts.map((c) => (
            <li key={c.key} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              <span className="font-medium tabular-nums text-fg">{c.value}</span>{c.label.toLowerCase()}
            </li>
          ))}
        </ul>
      </section>

      {waiting > 0 && (
        <Link to="/okrs" className="flex min-h-12 items-center gap-2 border-y border-line text-sm text-fg transition-opacity hover:opacity-75">
          <span className="flex-1">{waiting === 1 ? '1 of your key results needs' : `${waiting} of your key results need`} an update</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
        </Link>
      )}

      {kind === 'rings' ? (
        <div>
          <ul className="ws-stagger grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {shown.map((goal) => <GoalRing key={goal.id} goal={goal} today={timing ? timing.elapsed : null} />)}
          </ul>
          {timing && <p className="mt-5 text-xs text-fg-3">The red mark is today.</p>}
        </div>
      ) : <section className="ws-section overflow-hidden" aria-label="Goals"><PaceBoard cycle={cycle} goals={shown} /></section>}

      <div className="flex items-center justify-between gap-3">
        <Segmented label="Chart" options={KINDS} value={kind} onChange={choose} />
        <Link to="/okrs" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-fg-2 hover:text-fg">
          {list.length > MOST ? `All ${list.length} goals` : 'Open Goals'}<ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
