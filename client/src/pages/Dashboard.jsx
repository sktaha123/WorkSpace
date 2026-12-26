import { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { saveCsv } from '../utils/csv';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import useFeatures from '../hooks/useFeatures';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import MoreMenu from '../components/ui/MoreMenu';
import Filters, { FilterField } from '../components/ui/Filters';
import { useIsPhone } from '../hooks/useIsPhone';
import PageHeader from '../components/PageHeader';
import GoalsReport from '../components/report/GoalsReport';
import PeopleReport from '../components/report/PeopleReport';
import RightNow from '../components/report/RightNow';
import WorkChart from '../components/report/WorkChart';
import WorkReport from '../components/report/WorkReport';
import { chartPoints } from '../utils/report';
import { SkeletonBody } from '../components/SkeletonLoader';

const RANGES = [
  ['today', 'Today'], ['this_week', 'This week'], ['last_week', 'Last week'], ['this_month', 'This month'],
  ['last_month', 'Last month'], ['ytd', 'Year to date'], ['last_year', 'Last year'], ['custom', 'Custom range'],
];
const exportCSV = (teamMatrix) => saveCsv('goalstrand_analytics.csv', [
  ['Name', 'Role', 'Assigned Tasks', 'Completed', 'Right First Time %', 'Sent Back %', 'On Time %'],
  ...teamMatrix.map((m) => [m.name, m.role, m.assignedTasks, m.completed, m.firstPassRate, m.rejectionRate, m.onTimeRate ?? '']),
]);

export default function Dashboard() {
  const { activeCompany } = useAuth();
  const has = useFeatures();
  const [data, setData] = useState(null);
  const isPhone = useIsPhone();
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
  const { points, unit } = chartPoints(chart.performance, range, from);
  const period = range === 'custom' ? 'In these dates' : RANGES.find(([value]) => value === range)[1];

  const picksProject = isManager && has('PROJECTS') && data?.projects?.length > 0;
  const chosen = [view === 'overview' && range !== 'this_month' && period, picksProject && data.projects.find((p) => p.id === project)?.name].filter(Boolean).join(', ');
  const exportMenu = view === 'people' && chart.teamMatrix?.length > 0 && <MoreMenu items={[{ label: 'Save as a spreadsheet', icon: Download, onClick: () => exportCSV(chart.teamMatrix) }]} />;

  return (
    <div className="space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Reports"
        description={`What got done at ${activeCompany?.name}, and where work is stuck.`}
        more={!isPhone && exportMenu}
      />

      <div className="flex items-start gap-2 lg:gap-3">
        <div className="min-w-0"><PageTabs views={views} view={view} onChange={open} /></div>
        {view !== 'goals' && (view === 'overview' || picksProject) && (
          <span className="shrink-0">
            <Filters iconOnly={isPhone} active={chosen} onClear={() => { setRange('this_month'); setProject('all'); }}>
              {/* The period changes only the trend. */}
              {view === 'overview' && (
                <FilterField label="Time">
                  <select aria-label="Time range" className="ws-input" value={range} onChange={(e) => setRange(e.target.value)}>
                    {RANGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  {range === 'custom' && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="text-xs text-fg-3">From <input type="date" className="ws-input mt-1" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                      <label className="text-xs text-fg-3">To <input type="date" className="ws-input mt-1" value={to} onChange={(e) => setTo(e.target.value)} /></label>
                    </div>
                  )}
                </FilterField>
              )}
              {picksProject && (
                <FilterField label="Project">
                  <select aria-label="Project" className="ws-input" value={project} onChange={(e) => setProject(e.target.value)}>
                    <option value="all">All projects</option>
                    {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </FilterField>
              )}
            </Filters>
          </span>
        )}
        {isPhone && exportMenu}
      </div>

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

          {view === 'people' && <PeopleReport rows={chart.teamMatrix || []} />}
          {view === 'departments' && <WorkReport rows={chart.deptHealth || []} one="department" many="departments" linkTo={() => '/departments'} />}
          {view === 'projects' && <WorkReport rows={chart.projectHealth || []} one="project" many="projects" linkTo={(row) => `/projects/${row.id}`} />}
        </div>
      )}
    </div>
  );
}
