import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { saveCsv } from '../utils/csv';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { useIsPhone } from '../hooks/useIsPhone';
import useFeatures from '../hooks/useFeatures';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import ProgressBar from '../components/okr/ProgressBar';
import PageHeader from '../components/PageHeader';
import Avatar from '../components/ui/Avatar';
import GoalsReport from '../components/report/GoalsReport';
import RightNow from '../components/report/RightNow';
import WorkChart from '../components/report/WorkChart';
import { chartPoints } from '../utils/report';
import { SkeletonBody } from '../components/SkeletonLoader';

const RANGES = [
  ['today', 'Today'], ['this_week', 'This week'], ['last_week', 'Last week'], ['this_month', 'This month'],
  ['last_month', 'Last month'], ['ytd', 'Year to date'], ['last_year', 'Last year'], ['custom', 'Custom range'],
];
const COLUMNS = [
  { key: 'assignedTasks', label: 'Assigned', suffix: '' },
  { key: 'completed', label: 'Completed', suffix: '' },
  { key: 'firstPassRate', label: 'First time', suffix: '%' },
  { key: 'rejectionRate', label: 'Sent back', suffix: '%' },
  { key: 'onTimeRate', label: 'On time', suffix: '%' },
];

const exportCSV = (teamMatrix) => saveCsv('goalstrand_analytics.csv', [
  ['Name', 'Role', 'Assigned Tasks', 'Completed', 'First-Pass Rate %', 'Rejection Rate %', 'On-Time Rate %'],
  ...teamMatrix.map((m) => [m.name, m.role, m.assignedTasks, m.completed, m.firstPassRate, m.rejectionRate, m.onTimeRate]),
]);

function TeamTable({ rows }) {
  const [sort, setSort] = useState({ key: 'completed', desc: true });
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (sort.desc ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key])),
    [rows, sort],
  );
  return (
    <div className="overflow-x-auto" data-lenis-prevent>
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-fg-3">
            <th className="px-5 py-2.5 font-medium">Member</th>
            {COLUMNS.map((column) => (
              <th key={column.key} className="px-4 py-2.5 text-right font-medium" aria-sort={sort.key === column.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                <button
                  type="button"
                  className={`hover:text-fg ${sort.key === column.key ? 'text-fg' : ''}`}
                  onClick={() => setSort((prev) => ({ key: column.key, desc: prev.key === column.key ? !prev.desc : true }))}
                >
                  {column.label} {sort.key === column.key ? (sort.desc ? '↓' : '↑') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((member) => (
            <tr key={member.id} className="transition-colors hover:bg-surface-2">
              <td className="px-5 py-3">
                <span className="flex items-center gap-2.5">
                  <Avatar name={member.name} src={member.avatar_url} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-fg">{member.name}</span>
                    <span className="block text-2xs text-fg-3">{String(member.role).toLowerCase()}</span>
                  </span>
                </span>
              </td>
              {COLUMNS.map((column) => (
                <td key={column.key} className="px-4 py-3 text-right font-mono text-xs text-fg-2">{member[column.key]}{column.suffix}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The team table on a phone: one person per row, with the figure being compared on the right. */
function TeamList({ rows }) {
  const [key, setKey] = useState('completed');
  const column = COLUMNS.find((c) => c.key === key);
  const sorted = [...rows].sort((a, b) => b[key] - a[key]);
  return (
    <>
      <label className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">
        Compare by
        <select className="ws-input !w-auto" value={key} onChange={(e) => setKey(e.target.value)}>
          {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <ul className="divide-y divide-line">
        {sorted.map((member) => (
          <li key={member.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <Avatar name={member.name} src={member.avatar_url} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg">{member.name}</span>
              <span className="mb-2 block text-xs text-fg-3">{member.completed} of {member.assignedTasks} tasks done</span>
              <ProgressBar thin value={member.assignedTasks ? (member.completed / member.assignedTasks) * 100 : 0} label={`Tasks done by ${member.name}`} />
            </span>
            <span className="w-20 shrink-0 text-right">
              <span className="block font-mono text-sm text-fg">{member[key]}{column.suffix}</span>
              <span className="block text-xs text-fg-3">{column.label}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function HealthList({ title, rows, empty }) {
  return (
    <section className="ws-section p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-sm text-fg-3">{empty}</p> : (
        <ul className="mt-4 space-y-4">
          {rows.map((row) => (
            <li key={row.id}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-1.5 text-fg">
                  {row.isHighRisk && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-bad" aria-label="Many tasks overdue" />}
                  <span className="truncate">{row.name}</span>
                </span>
                <span className="shrink-0 font-mono text-xs text-fg-3">
                  {row.completed}/{row.total} done{row.overdue ? `, ${row.overdue} overdue` : ''}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-surface-3" title={`${row.effortTotal ?? 0} effort points`}>
                <div className={`ws-fill h-full ${row.isHighRisk ? 'bg-bad' : 'bg-fg-2'}`} style={{ width: `${row.completionRate}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { activeCompany } = useAuth();
  const isPhone = useIsPhone();
  const has = useFeatures();
  const [data, setData] = useState(null);
  const [range, setRange] = useState('this_month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [project, setProject] = useState('all');

  const companyId = activeCompany?.id;
  const waitingForDates = range === 'custom' && (!from || !to);

  const load = useCallback(async () => {
    if (waitingForDates) return null;
    const params = new URLSearchParams({ range });
    if (range === 'custom') { params.set('fromDate', from); params.set('toDate', to); }
    if (project !== 'all') params.set('projectId', project);
    const res = await API.get(`/companies/${companyId}/dashboard/stats?${params}`);
    return () => setData(res.data);
  }, [companyId, range, from, to, project, waitingForDates]);
  const { failed, refreshing, reload } = useLoad(load, ['tasks', 'projects', 'departments', 'company', 'attendance']);

  const stats = data?.stats || {};
  const chart = data?.chartData || {};
  const isManager = ['OWNER', 'ADMIN', 'MANAGER'].includes(data?.role);
  const views = [
    { value: 'overview', label: 'Overview' },
    ...(has('GOALS') ? [{ value: 'goals', label: 'Goals' }] : []),
    ...(isManager ? [{ value: 'people', label: 'People' }] : []),
    ...(isManager && has('DEPARTMENTS') ? [{ value: 'departments', label: 'Departments' }] : []),
    ...(isManager && has('PROJECTS') ? [{ value: 'projects', label: 'Projects' }] : []),
  ];
  const [view, open] = useView(views);
  const { points, unit } = chartPoints(chart.performance, range === 'ytd' || range === 'last_year');
  const period = range === 'custom' ? 'In these dates' : RANGES.find(([value]) => value === range)[1];

  return (
    <div className="space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Reports"
        description={`What got done at ${activeCompany?.name}, and where work is stuck.`}
      />

      <PageTabs views={views} view={view} onChange={open} />

      {view !== 'goals' && (
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {/* The period changes only the trend. */}
          {view === 'overview' && (
            <select aria-label="Time range" className="ws-input max-lg:min-w-0 max-lg:flex-1 lg:!w-auto" value={range} onChange={(e) => setRange(e.target.value)}>
              {RANGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
          {isManager && has('PROJECTS') && data?.projects?.length > 0 && (
            <select aria-label="Project" className="ws-input max-lg:min-w-0 max-lg:flex-1 lg:!w-auto lg:max-w-[200px]" value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="all">All projects</option>
              {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          {view === 'people' && chart.teamMatrix?.length > 0 && (
            <button type="button" className="ws-btn-secondary" onClick={() => exportCSV(chart.teamMatrix)}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
          )}
        </div>
      )}

      {view === 'overview' && range === 'custom' && (
        <div className="ws-section flex flex-wrap items-center gap-3 p-3">
          <label className="text-xs text-fg-3">From <input type="date" className="ws-input ml-2 !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-xs text-fg-3">To <input type="date" className="ws-input ml-2 !w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
      )}

      {failed ? (
        <LoadFailed onRetry={reload} />
      ) : !data ? (
        <SkeletonBody shape="cards" overview />
      ) : (
        <div aria-busy={refreshing} className={`space-y-6 transition-opacity sm:space-y-8 ${refreshing ? 'opacity-50' : ''}`}>
          {view === 'overview' && (
            <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-14">
              <WorkChart key={`${range}-${from}-${to}-${project}`} points={points} unit={unit} period={period} />
              <RightNow stats={stats} distribution={chart.taskDistribution || []} isManager={isManager} />
            </div>
          )}

          {view === 'goals' && <GoalsReport />}

          {view === 'people' && (
            <section className="ws-section overflow-hidden">
              <h2 className="border-b border-line px-4 py-3.5 text-sm font-semibold text-fg sm:px-5">Team quality</h2>
              {chart.teamMatrix?.length ? (isPhone ? <TeamList rows={chart.teamMatrix} /> : <TeamTable rows={chart.teamMatrix} />) : <p className="px-5 py-6 text-sm text-fg-3">No assigned tasks yet.</p>}
            </section>
          )}

          {view === 'departments' && <HealthList title="Department health" rows={chart.deptHealth || []} empty="No department has tasks yet." />}
          {view === 'projects' && <HealthList title="Project health" rows={chart.projectHealth || []} empty="No project has tasks yet." />}
        </div>
      )}
    </div>
  );
}
