import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useChoice from '../../hooks/useChoice';
import useLoad from '../../hooks/useLoad';
import { okrApi } from '../../services/okrApi';
import { HEALTH, goalFigure, healthMeta, needsUpdate, periodName, running } from '../../utils/okr';
import PaceBoard from '../okr/PaceBoard';
import Ring from '../ui/Ring';
import Segmented from '../ui/Segmented';
import EmptyState from '../EmptyState';
import LoadFailed from '../LoadFailed';
import Headline from './Headline';
import { SkeletonBody } from '../SkeletonLoader';

const KEY = 'ws_goals_chart';
const KINDS = [{ value: 'rings', label: 'Rings' }, { value: 'bars', label: 'Bars' }];
const COLORS = { ON_TRACK: 'var(--ws-ok)', AT_RISK: 'var(--ws-warn)', OFF_TRACK: 'var(--ws-bad)' };
const WORST_FIRST = ['OFF_TRACK', 'AT_RISK', 'ON_TRACK'];
const MOST = 12;

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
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

function GoalRing({ goal }) {
  const today = goal.progress?.elapsed_pct ?? null;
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
          <span className="text-2xl font-semibold leading-none tracking-tight text-fg">{goalFigure(goal)}</span>
        </Ring>
        <span className="mt-3 line-clamp-2 text-sm font-medium text-fg">{goal.title}</span>
        <span className={`mt-0.5 text-xs ${unmeasured ? 'text-fg-3' : health.text}`}>{health.label}{periodName(goal) && <span className="text-fg-3">, {lower(periodName(goal))}</span>}</span>
      </Link>
    </li>
  );
}

/** The goals that are running, the ones in trouble first, each against how much of the time is gone. */
export default function GoalsReport() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  const [data, setData] = useState(null);
  const [kind, choose] = useChoice(KEY, KINDS.map((k) => k.value));

  const load = useCallback(async () => {
    const [all, mine] = await Promise.all([okrApi.listObjectives(companyId), okrApi.getMine(companyId)]);
    const list = running(all.objectives).filter((o) => o.status === 'ACTIVE' && !o.waits).sort((a, b) => rank(a) - rank(b));
    const waiting = (mine.keyResults || []).filter((k) => needsUpdate(k, k.objective)).length;
    return () => setData({ list, waiting });
  }, [companyId]);
  const { failed, reload } = useLoad(load, ['okrs']);

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!data) return <SkeletonBody shape="cards" />;
  const { list, waiting } = data;
  if (list.length === 0) {
    return (
      <EmptyState
        title="No goals running"
        description="Goals show here while they run."
        action={<Link to="/okrs" className="ws-btn-secondary">Open Goals</Link>}
      />
    );
  }

  const counts = [...Object.keys(HEALTH), null].map((health) => ({
    label: healthMeta(health).label.toLowerCase(), color: COLORS[health] || 'var(--ws-line-strong)',
    value: list.filter((g) => (health ? g.progress?.health === health : !HEALTH[g.progress?.health])).length,
  }));
  const shown = list.slice(0, MOST);

  return (
    <div className="space-y-3 lg:space-y-4">
      <Headline keys={counts}>{headlineFor(list)}</Headline>

      {waiting > 0 && (
        <Link to="/okrs" className="ws-section flex min-h-14 items-center gap-2 px-4 text-sm font-medium sm:px-5 text-fg transition-opacity hover:opacity-75">
          <span className="flex-1">{waiting === 1 ? '1 of your numbers needs' : `${waiting} of your numbers need`} an update</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
        </Link>
      )}

      {kind === 'rings' ? (
        <div className="ws-section p-5">
          <ul className="ws-stagger grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {shown.map((goal) => <GoalRing key={goal.id} goal={goal} />)}
          </ul>
          <p className="mt-5 text-xs text-fg-3">The small line is where the goal should be today.</p>
        </div>
      ) : <section className="ws-section overflow-hidden" aria-label="Goals"><PaceBoard goals={shown} /></section>}

      <div className="flex items-center justify-between gap-3">
        <Segmented label="Chart" options={KINDS} value={kind} onChange={choose} />
        <Link to="/okrs" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-fg-2 hover:text-fg">
          {list.length > MOST ? `All ${list.length} goals` : 'Open Goals'}<ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
