import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import { useIsPhone } from '../hooks/useIsPhone';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import AccessRestricted from '../components/AccessRestricted';
import PageHeader from '../components/PageHeader';
import LoadFailed from '../components/LoadFailed';
import { SkeletonBody } from '../components/SkeletonLoader';
import Avatar from '../components/ui/Avatar';
import Stat, { StatRow } from '../components/ui/Stat';
import HealthBadge from '../components/okr/HealthBadge';
import ProgressBar from '../components/okr/ProgressBar';
import { plural } from '../components/home/homeData';
import { formatPct } from '../utils/okr';

const AREAS = ['tasks', 'okrs', 'company'];
const GOALS_SHOWN = 8;
const TASKS_SHOWN = 3;

const dayText = (day, options = { day: 'numeric', month: 'long' }) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, options);
const weekText = ({ start, end }) => `${dayText(start)} to ${dayText(end)}`;

const movedText = (goal, since) => {
  if (!goal.progress?.key_result_count) return 'No key results yet';
  if (!goal.updated) return `No check-in since ${since}`;
  if (goal.moved === 0) return `No change since ${since}`;
  return `${goal.moved > 0 ? 'Up' : 'Down'} ${plural(Math.abs(goal.moved), 'point', 'points')} since ${since}`;
};

const lateSub = ({ lateCount, late }) => {
  const people = late.filter((group) => group.person).length;
  if (!lateCount) return 'Nothing is late';
  return people ? `with ${plural(people, 'person', 'people')}` : 'Assigned to nobody';
};

function Section({ title, link, to, children }) {
  return (
    <section className="ws-section overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4 sm:px-5 sm:pt-5">
        <h2 className="ws-h">{title}</h2>
        <Link to={to} className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 hover:text-fg">{link}</Link>
      </div>
      {children}
    </section>
  );
}

const Quiet = ({ children }) => <p className="px-4 py-6 text-sm text-fg-3 sm:px-5">{children}</p>;

function Goals({ summary }) {
  const since = dayText(summary.week.start);
  return (
    <Section title="Goals now" link="Open Goals" to="/okrs">
      {summary.goals.length === 0 ? <Quiet>{summary.cycle ? 'No active goal in this cycle yet.' : 'No goal cycle is running.'}</Quiet> : (
        <ul className="divide-y divide-line">
          {summary.goals.slice(0, GOALS_SHOWN).map((goal) => (
            <li key={goal.id}>
              <Link to={`/okrs/${goal.id}`} className="block space-y-2 px-4 py-3.5 transition-colors hover:bg-surface-2 active:bg-surface-2 sm:px-5">
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words text-sm text-fg">{goal.title}</span>
                  <HealthBadge health={goal.progress?.health} />
                </span>
                <ProgressBar thin value={goal.progress?.progress_pct} elapsed={goal.progress?.elapsed_pct} health={goal.progress?.health} label={`Progress of ${goal.title}`} />
                <span className="flex justify-between gap-3 text-xs text-fg-3">
                  <span className="min-w-0 truncate">{movedText(goal, since)}{goal.owner ? `, ${goal.owner.name}` : ''}</span>
                  <span className="shrink-0 tabular-nums">{formatPct(Math.round(goal.progress?.progress_pct || 0))}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {summary.goals.length > GOALS_SHOWN && <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">And {summary.goals.length - GOALS_SHOWN} more in Goals.</p>}
    </Section>
  );
}

function Late({ groups }) {
  return (
    <Section title="Late now, by person" link="Open tasks" to="/tasks">
      {groups.length === 0 ? <Quiet>Nothing is late.</Quiet> : (
        <ul className="divide-y divide-line">
          {groups.map(({ person, tasks }) => (
            <li key={person?.id || 'nobody'} className="flex gap-3 px-4 py-3.5 sm:px-5">
              <Avatar name={person?.name || '?'} src={person?.avatar_url} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-fg">{person?.name || 'Assigned to nobody'}</span>
                  <span className="shrink-0 text-xs text-bad">{tasks.length} late</span>
                </p>
                <ul className="mt-1 space-y-1">
                  {tasks.slice(0, TASKS_SHOWN).map((task) => (
                    <li key={task.id} className="flex items-baseline justify-between gap-3 text-sm text-fg-2">
                      <span className="min-w-0 truncate">{task.title}</span>
                      <span className="shrink-0 text-xs text-fg-3">{task.status === 'REVIEW' ? 'In review, due' : 'Due'} {dayText(task.due, { day: 'numeric', month: 'short' })}</span>
                    </li>
                  ))}
                </ul>
                {tasks.length > TASKS_SHOWN && <p className="mt-1 text-xs text-fg-3">And {tasks.length - TASKS_SHOWN} more</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Finished({ summary }) {
  return (
    <Section title="Finished last week" link="Open Reports" to="/dashboard/reports">
      {summary.done.length === 0 ? <Quiet>No task was finished last week.</Quiet> : (
        <ul className="divide-y divide-line">
          {summary.done.map((task) => (
            <li key={task.id} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
              <span className="min-w-0 truncate text-fg-2">{task.title}</span>
              <span className="max-w-[45%] shrink-0 truncate text-xs text-fg-3">{task.person?.name || 'Assigned to nobody'}</span>
            </li>
          ))}
        </ul>
      )}
      {summary.doneCount > summary.done.length && <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">And {summary.doneCount - summary.done.length} more.</p>}
    </Section>
  );
}

/** Last week and where things stand now, for owners, admins and managers. The Monday alert opens it. */
export default function WeeklySummary() {
  const { may } = usePermissions();
  return may('REPORTS_SEE') ? <Summary /> : <AccessRestricted message="This page is for people who see reports. The owner decides who that is." />;
}

function Summary() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  const [summary, setSummary] = useState(null);
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/dashboard/week`);
    return () => setSummary(data.summary);
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, AREAS);
  const goals = useFeatures()('GOALS');
  const isPhone = useIsPhone();
  // A phone shows one list at a time, a computer has room for all of them.
  const views = [
    ...(goals ? [{ value: 'goals', label: 'Goals', count: summary?.goalCount }] : []),
    { value: 'late', label: 'Late', count: summary?.lateCount },
    { value: 'finished', label: 'Finished', count: summary?.doneCount },
  ];
  const [view, open] = useView(views);
  const show = (value) => !isPhone || view === value;

  return (
    <div className="space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Weekly summary" description={summary ? `Last week, ${weekText(summary.week)}, and where things stand now.` : 'Last week, and where things stand now.'} keepDescription />
      {failed ? <LoadFailed onRetry={reload} /> : loading || !summary ? <SkeletonBody shape="cards" /> : (
        <>
          <StatRow>
            {goals && <Stat label="Goals behind" value={summary.behindCount} tone={summary.behindCount ? 'warn' : 'default'} sub={summary.goalCount ? `of ${plural(summary.goalCount, 'goal', 'goals')} with results` : 'No goals with results yet'} />}
            <Stat label="Late tasks" value={summary.lateCount} tone={summary.lateCount ? 'bad' : 'default'} sub={lateSub(summary)} />
            <Stat label="Finished last week" value={summary.doneCount} sub={`${summary.doneBefore} the week before`} />
            <Stat label="Due this week" value={summary.dueCount} sub="Still open, until Sunday" />
          </StatRow>
          {isPhone && <PageTabs views={views} view={view} onChange={open} />}
          <div className={`grid grid-cols-1 items-start gap-y-3 lg:gap-y-4 lg:gap-x-4 ${goals ? 'lg:grid-cols-2' : ''}`}>
            {goals && show('goals') && <Goals summary={summary} />}
            <div className="min-w-0 space-y-3 lg:space-y-4">
              {show('late') && <Late groups={summary.late} />}
              {show('finished') && <Finished summary={summary} />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
