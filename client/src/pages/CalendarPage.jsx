import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import { useIsPhone } from '../hooks/useIsPhone';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import LoadFailed from '../components/LoadFailed';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { RouteSkeleton } from '../components/SkeletonLoader';
import Avatar from '../components/ui/Avatar';
import Segmented from '../components/ui/Segmented';
import { holidayOn } from '../utils/holidays';
import { STAGES } from '../components/tasks/taskMeta';

const AREAS = ['tasks', 'projects', 'attendance', 'company'];
const IN_CELL = 3; // entries a day shows on a computer before "more"

const localDay = (date) => date.toLocaleDateString('en-CA'); // YYYY-MM-DD
const dateOf = (day) => new Date(`${day}T00:00:00`);
const longDate = (day) => dateOf(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (day) => dateOf(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const stageName = (status) => STAGES.find((s) => s.id === status)?.title || status;
const EMPTY = { holiday: null, away: [], projects: [], tasks: [], holidays: [] };

/** { day: { holiday, away, projects, tasks } } for the days of one month. */
const byDay = (days, { tasks, projects, away, holidays = [] }, today) => Object.fromEntries(days.map((day) => [day, {
  holiday: holidayOn(holidays, day) || null,
  away: away.filter((l) => l.start <= day && day <= l.end),
  projects: projects.filter((p) => p.due === day),
  tasks: tasks.filter((t) => t.due === day).map((t) => ({ ...t, late: t.status !== 'COMPLETED' && day < today })),
}]));

const summary = ({ holiday, away, projects, tasks }) => [
  holiday && `closed for ${holiday}`,
  tasks.length && `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} due`,
  projects.length && `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} due`,
  away.length && `${away.length} away`,
].filter(Boolean).join(', ') || 'nothing';

// The same marks in the grid and in the legend.
const TaskMark = ({ late }) => <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${late ? 'bg-bad' : 'bg-fg-2'}`} />;
const ProjectMark = () => <span aria-hidden="true" className="h-1 w-3 shrink-0 rounded-[1px] bg-accent-text" />;
const AwayMark = () => <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full border border-fg-2" />;
const HolidayMark = () => <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rotate-45 bg-fg-2" />;

function Marks({ entries }) {
  return (
    <span className="flex h-1.5 items-center justify-center gap-1">
      {entries.holiday && <HolidayMark />}
      {entries.tasks.length > 0 && <TaskMark late={entries.tasks.some((t) => t.late)} />}
      {entries.projects.length > 0 && <ProjectMark />}
      {entries.away.length > 0 && <AwayMark />}
    </span>
  );
}

function CellEntries({ entries }) {
  const all = [
    ...(entries.holiday ? [{ key: 'holiday', mark: <HolidayMark />, text: entries.holiday }] : []),
    ...entries.projects.map((p) => ({ key: p.id, mark: <ProjectMark />, text: p.name })),
    ...entries.away.map((l) => ({ key: l.id, mark: <AwayMark />, text: `${l.person?.name || 'Someone'} away` })),
    ...entries.tasks.map((t) => ({ key: t.id, mark: <TaskMark late={t.late} />, text: t.title, done: t.status === 'COMPLETED' })),
  ];
  const shown = all.length > IN_CELL ? all.slice(0, IN_CELL - 1) : all;
  return (
    <span className="mt-1.5 block w-full space-y-1">
      {shown.map((entry) => (
        <span key={entry.key} className={`flex items-center gap-1.5 text-xs ${entry.done ? 'text-fg-3 line-through' : 'text-fg-2'}`}>{entry.mark}<span className="truncate">{entry.text}</span></span>
      ))}
      {all.length > shown.length && <span className="block text-xs text-fg-3">{all.length - shown.length} more</span>}
    </span>
  );
}

const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5';
const LINK = `${ROW} transition-colors active:bg-surface-2 lg:hover:bg-surface-2`;

function Day({ day, today, entries }) {
  const { holiday, away, projects, tasks } = entries;
  return (
    <section className="ws-section overflow-hidden" aria-live="polite" aria-label={longDate(day)}>
      <h2 className="border-b border-line px-4 py-3.5 text-sm font-semibold text-fg sm:px-5">{day === today ? `Today, ${longDate(day)}` : longDate(day)}</h2>
      {!holiday && !away.length && !projects.length && !tasks.length ? (
        <EmptyState small scene="calendar" title="Nothing is due, and nobody is away." />
      ) : (
        <ul className="divide-y divide-line">
          {holiday && (
            <li className={ROW}>
              <span className="flex w-6 justify-center"><HolidayMark /></span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm text-fg">{holiday}</span>
                <span className="block text-xs text-fg-3">The company is closed</span>
              </span>
            </li>
          )}
          {away.map((leave) => (
            <li key={leave.id} className={ROW}>
              <Avatar name={leave.person?.name || '?'} src={leave.person?.avatar_url} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{leave.person?.name || 'Someone'} is away</span>
                <span className="block text-xs text-fg-3">{leave.start === leave.end ? 'This day only' : `${shortDate(leave.start)} to ${shortDate(leave.end)}`}</span>
              </span>
            </li>
          ))}
          {projects.map((project) => (
            <li key={project.id}>
              <Link to={`/projects/${project.id}`} className={LINK}>
                <span className="flex w-6 justify-center"><ProjectMark /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{project.name}</span>
                  <span className="block text-xs text-fg-3">Project due{project.status === 'COMPLETED' ? ', done' : ''}</span>
                </span>
              </Link>
            </li>
          ))}
          {tasks.map((task) => (
            <li key={task.id}>
              <Link to="/tasks" state={{ openTask: task.id }} className={LINK}>
                <Avatar name={task.person?.name || '?'} src={task.person?.avatar_url} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${task.status === 'COMPLETED' ? 'text-fg-3 line-through' : 'text-fg'}`}>{task.title}</span>
                  <span className="block truncate text-xs text-fg-3">
                    <span className={task.late ? 'text-bad' : ''}>{task.late ? `Late, ${stageName(task.status).toLowerCase()}` : stageName(task.status)}</span>
                    {task.project ? ` · ${task.project}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One month of due dates and approved leave. Choosing a day lists what is on it. */
export default function CalendarPage() {
  const isPhone = useIsPhone();
  const { activeCompany, user } = useAuth();
  const { canManage, leadsDepartment } = usePermissions();
  const showProjects = useFeatures()('PROJECTS');
  const seesOthers = canManage || leadsDepartment;
  const companyId = activeCompany?.id;
  const today = localDay(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [scope, setScope] = useState('ALL');
  const [data, setData] = useState(EMPTY);

  const load = useCallback(async () => {
    const res = await API.get(`/companies/${companyId}/calendar`, { params: { month } });
    return () => setData(res.data);
  }, [companyId, month]);
  const { loading, failed, refreshing, reload } = useLoad(load, AREAS);

  const [year, number] = month.split('-').map(Number);
  const days = useMemo(() => Array.from({ length: new Date(year, number, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`), [month, year, number]);
  const entries = useMemo(() => {
    const own = (person) => scope === 'ALL' || person?.id === user?.id;
    return byDay(days, { projects: showProjects ? data.projects : [], tasks: data.tasks.filter((t) => own(t.person)), away: data.away.filter((l) => own(l.person)), holidays: data.holidays }, today);
  }, [days, data, scope, user?.id, today, showProjects]);

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const show = (next) => {
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };
  const shift = (step) => show(localDay(new Date(year, number - 1 + step, 1)).slice(0, 7));
  const lead = (dateOf(days[0]).getDay() + 6) % 7; // weeks start on Monday
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: isPhone ? 'narrow' : 'short' }));
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-lg text-fg-2 active:opacity-50 lg:h-9 lg:w-9 lg:hover:bg-surface-2';

  return (
    <div className="space-y-3 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Calendar"
        description="What is due, who is away, and when you are closed."
        actions={seesOthers && <Segmented label="Whose work" value={scope} onChange={setScope} options={[{ value: 'MINE', label: 'Mine' }, { value: 'ALL', label: leadsDepartment ? 'My team' : 'Everyone' }]} />}
      />
      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-10">
        <section aria-label="Choose a day" aria-busy={refreshing} className={`min-w-0 transition-opacity delay-150 ${refreshing ? 'opacity-50' : ''}`}>
          <div className="mb-1 flex items-center justify-between max-lg:-mx-3 lg:mb-3 lg:justify-start lg:gap-1">
            <button type="button" onClick={() => shift(-1)} className={arrow} aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
            <h2 className="text-center text-sm font-semibold text-fg lg:w-40">{dateOf(days[0]).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
            <button type="button" onClick={() => shift(1)} className={arrow} aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
            {!isPhone && month !== today.slice(0, 7) && <button type="button" onClick={() => show(today.slice(0, 7))} className="ws-btn-secondary ml-2">Today</button>}
          </div>
          <div className="grid grid-cols-7 text-2xs text-fg-3 max-lg:text-center" aria-hidden="true">
            {weekdays.map((name, i) => <span key={i} className="py-1 lg:px-2">{name}</span>)}
          </div>
          <div className="grid grid-cols-7 lg:border-l lg:border-t lg:border-line">
            {!isPhone && lead > 0 && <span className="border-b border-r border-line" style={{ gridColumn: `span ${lead}` }} aria-hidden="true" />}
            {days.map((day, i) => (
              <button
                key={day}
                type="button"
                aria-pressed={day === selected}
                aria-label={`${longDate(day)}, ${summary(entries[day])}`}
                onClick={() => setSelected(day)}
                style={isPhone && i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                className={isPhone
                  ? `flex h-11 flex-col items-center justify-center gap-1.5 rounded-lg ${day === selected ? 'bg-surface-3' : ''}`
                  : `flex min-h-28 min-w-0 flex-col items-start border-b border-r border-line p-2 text-left transition-colors ${day === selected ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
              >
                <span className={`tabular-nums text-sm leading-none ${day === today ? 'font-medium text-accent-text' : 'text-fg'}`}>{i + 1}</span>
                {isPhone ? <Marks entries={entries[day]} /> : <CellEntries entries={entries[day]} />}
              </button>
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 lg:mt-3 gap-y-1.5 text-xs text-fg-3">
            <span className="flex items-center gap-1.5"><TaskMark /> Task</span>
            <span className="flex items-center gap-1.5"><TaskMark late /> Late</span>
            {showProjects && <span className="flex items-center gap-1.5"><ProjectMark /> Project</span>}
            <span className="flex items-center gap-1.5"><AwayMark /> {seesOthers ? 'Someone away' : 'You are away'}</span>
            <span className="flex items-center gap-1.5"><HolidayMark /> Holiday</span>
          </p>
        </section>
        <Day day={selected} today={today} entries={entries[selected] || EMPTY} />
      </div>
    </div>
  );
}
