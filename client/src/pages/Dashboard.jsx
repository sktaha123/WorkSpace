import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldCheck, Calendar, ChevronDown, TrendingUp, Clock, Award,
  AlertTriangle, ArrowUpDown, Download, Zap, Target, Activity, BarChart2
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, CartesianGrid,
} from 'recharts';

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#8b5cf6', '#a3e635', '#ef4444'];
const STAGE_COLORS = {
  'Todo': '#94a3b8',
  'In Progress': '#3b82f6',
  'Under Review': '#f59e0b',
  'Completed': '#a3e635',
  'Overdue': '#ef4444',
};

const GRAPH_FILTERS = [
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'ytd', label: 'YTD' },
  { id: 'last_year', label: 'Last Year' },
  { id: 'custom', label: 'Custom Range' },
];

const ROLE_BADGE = {
  OWNER: 'bg-purple-100 text-purple-700',
  ADMIN: 'bg-blue-100 text-blue-700',
  MANAGER: 'bg-amber-100 text-amber-700',
  EMPLOYEE: 'bg-slate-100 text-slate-600',
};

/* ─── Tooltip ─────────────────────────────────────────────────── */
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="p-3 rounded-2xl bg-slate-900/95 border border-slate-700 text-xs shadow-2xl backdrop-blur-md text-white space-y-1.5">
      <p className="text-slate-400 font-semibold tracking-wide uppercase text-[10px]">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
          <p className="font-black text-sm" style={{ color: p.color }}>
            {p.value} <span className="text-slate-400 font-normal text-xs">{p.name}</span>
          </p>
        </div>
      ))}
    </div>
  );
};

/* ─── KPI Card ─────────────────────────────────────────────────── */
function KpiCard({ label, value, sub, icon: Icon, iconBg, iconColor, valueColor = 'text-slate-900', accent, accentMax = 100, isLastOnMobile }) {
  return (
    <div className={`p-3 sm:p-5 space-y-1 sm:space-y-2 bg-slate-50/70 sm:bg-transparent rounded-xl sm:rounded-none border border-slate-100 sm:border-none transition-colors ${isLastOnMobile ? 'col-span-2 sm:col-span-1' : ''}`}>
      <div className="flex items-center justify-between gap-1">
        <span className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">{label}</span>
        <div className={`p-1 sm:p-2 rounded-md sm:rounded-xl ${iconBg} shrink-0`}>
          <Icon className={`w-3 h-3 sm:w-4 sm:h-4 ${iconColor}`} />
        </div>
      </div>
      <p className={`text-xl sm:text-3xl font-black tracking-tight ${valueColor}`}>{value}</p>
      <p className="text-[9px] sm:text-[11px] text-slate-400 font-semibold leading-snug line-clamp-1">{sub}</p>
      {accent != null && (
        <div className="w-full h-1 sm:h-1.5 bg-slate-200/60 rounded-full overflow-hidden mt-1">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${Math.min((accent / accentMax) * 100, 100)}%`,
              background: accent >= 80 ? '#a3e635' : accent >= 50 ? '#f59e0b' : '#ef4444',
            }}
          />
        </div>
      )}
    </div>
  );
}

/* ─── Sortable Table ───────────────────────────────────────────── */
function SortableTable({ data }) {
  const [sortKey, setSortKey] = useState('completed');
  const [sortDir, setSortDir] = useState('desc');

  const sorted = useMemo(() =>
    [...data].sort((a, b) => sortDir === 'desc' ? b[sortKey] - a[sortKey] : a[sortKey] - b[sortKey]),
    [data, sortKey, sortDir]
  );

  const cols = [
    { key: 'assignedTasks', label: 'Assigned' },
    { key: 'completed', label: 'Completed' },
    { key: 'firstPassRate', label: '1st Pass %' },
    { key: 'rejectionRate', label: 'Rejection %' },
    { key: 'onTimeRate', label: 'On-Time %' },
  ];

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortKey(key); setSortDir('desc'); }
  };

  const getRateColor = (val) => val >= 80 ? 'text-[#3f6212]' : val >= 50 ? 'text-amber-600' : 'text-red-500';
  const avatarColors = ['bg-violet-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-pink-500', 'bg-cyan-500'];

  const totals = useMemo(() => ({
    assignedTasks: data.reduce((s, m) => s + (m.assignedTasks || 0), 0),
    completed: data.reduce((s, m) => s + (m.completed || 0), 0),
  }), [data]);

  return (
    <div>
      {data.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-50 border-b border-slate-100 text-[11px] sm:text-xs font-bold text-slate-500 flex-wrap">
          <span>{data.length} members</span>
          <div className="flex items-center gap-3 ml-auto">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
              {totals.assignedTasks} assigned
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#a3e635] inline-block" />
              {totals.completed} done
            </span>
          </div>
        </div>
      )}
      <div className="overflow-x-auto scrollbar-thin" data-lenis-prevent>
        <table className="w-full text-left border-collapse min-w-[540px]">
          <thead>
            <tr className="border-b border-slate-100 text-[10px] sm:text-xs">
              <th className="py-2.5 px-3 sm:px-4 font-bold text-slate-400 uppercase tracking-wider">Member</th>
              {cols.map(c => (
                <th
                  key={c.key}
                  className="text-right py-2.5 px-3 sm:px-4 font-bold text-slate-400 uppercase tracking-wider cursor-pointer select-none hover:text-slate-700 transition-colors"
                  onClick={() => handleSort(c.key)}
                >
                  <span className="flex items-center justify-end gap-1">
                    {c.label}
                    <ArrowUpDown className={`w-3 h-3 ${sortKey === c.key ? 'text-[#a3e635]' : 'opacity-30'}`} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-[11px] sm:text-xs">
            {sorted.map((m, idx) => {
              const initials = m.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
              return (
                <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors">
                  <td className="py-2.5 px-3 sm:px-4">
                    <div className="flex items-center gap-2">
                      {m.avatar_url
                        ? <img src={m.avatar_url} alt={m.name} className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover shrink-0" />
                        : <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full ${avatarColors[idx % avatarColors.length]} text-white text-[9px] sm:text-[10px] font-black flex items-center justify-center shrink-0`}>{initials}</div>
                      }
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate max-w-[110px] sm:max-w-[140px]">{m.name}</p>
                        <span className={`text-[8px] sm:text-[9px] font-bold px-1.5 py-0.2 rounded-full ${ROLE_BADGE[m.role] || ROLE_BADGE.EMPLOYEE}`}>{m.role}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-700">{m.assignedTasks}</td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-700">{m.completed}</td>
                  <td className={`py-2.5 px-3 sm:px-4 text-right font-black ${getRateColor(m.firstPassRate)}`}>{m.firstPassRate}%</td>
                  <td className={`py-2.5 px-3 sm:px-4 text-right font-black ${m.rejectionRate > 30 ? 'text-red-500' : 'text-slate-600'}`}>{m.rejectionRate}%</td>
                  <td className={`py-2.5 px-3 sm:px-4 text-right font-black ${getRateColor(m.onTimeRate)}`}>{m.onTimeRate}%</td>
                </tr>
              );
            })}
            {sorted.length === 0 && (
              <tr><td colSpan="6" className="py-8 text-center text-slate-400 text-xs font-semibold">No team data for this period</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Health Bar ───────────────────────────────────────────────── */
function HealthBar({ label, rate, isHighRisk, effortTotal }) {
  const barColor = isHighRisk ? '#ef4444' : rate >= 80 ? '#a3e635' : rate >= 50 ? '#f59e0b' : '#94a3b8';
  return (
    <div className="py-2.5 sm:py-3 border-b border-slate-50 last:border-b-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isHighRisk && <AlertTriangle className="w-3 h-3 text-red-500 shrink-0" />}
          <span className="text-[11px] sm:text-xs font-bold text-slate-800 truncate">{label}</span>
          {effortTotal > 0 && (
            <span className="text-[9px] text-slate-400 font-semibold shrink-0">{effortTotal} pts</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isHighRisk && (
            <span className="text-[8px] sm:text-[9px] font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded-full">High Risk</span>
          )}
          <span className="text-[11px] sm:text-xs font-black" style={{ color: barColor }}>{rate}%</span>
        </div>
      </div>
      <div className="w-full h-1.5 sm:h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${rate}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
}

/* ─── Donut Legend ─────────────────────────────────────────────── */
function DonutLegend({ data }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-3 border-t border-slate-100 text-[10px] sm:text-[11px]">
      {data.map(item => {
        const color = STAGE_COLORS[item.name] || '#94a3b8';
        return (
          <div key={item.name} className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <span className="text-slate-600 font-semibold truncate">{item.name}</span>
            <span className="ml-auto font-black text-slate-800 shrink-0">{item.value}</span>
          </div>
        );
      })}
      {total > 0 && (
        <div className="col-span-2 pt-1 border-t border-slate-100 flex items-center justify-between">
          <span className="text-slate-400 font-semibold">Total</span>
          <span className="font-black text-slate-800">{total}</span>
        </div>
      )}
    </div>
  );
}

/* ─── CSV Export ───────────────────────────────────────────────── */
function exportCSV(teamMatrix) {
  const header = 'Name,Role,Assigned Tasks,Completed,First-Pass Rate %,Rejection Rate %,On-Time Rate %\n';
  const rows = teamMatrix.map(m =>
    `"${m.name}",${m.role},${m.assignedTasks},${m.completed},${m.firstPassRate},${m.rejectionRate},${m.onTimeRate}`
  ).join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'worksphere_analytics.csv'; a.click();
  URL.revokeObjectURL(url);
}

/* ─── Main Dashboard ───────────────────────────────────────────── */
export default function Dashboard() {
  const { activeCompany, user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chartFetching, setChartFetching] = useState(false);
  const [timeGreeting, setTimeGreeting] = useState('Good morning');

  const [graphFilter, setGraphFilter] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedProject, setSelectedProject] = useState('all');
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setTimeGreeting('Good morning');
    else if (hour < 18) setTimeGreeting('Good afternoon');
    else setTimeGreeting('Good evening');
  }, []);

  const hasLoadedOnceRef = useRef(false);

  const fetchDashboardStats = useCallback(async () => {
    if (!activeCompany) { setLoading(false); return; }
    try {
      if (!hasLoadedOnceRef.current) setLoading(true);
      else setChartFetching(true);

      let query = `?range=${graphFilter}`;
      if (graphFilter === 'custom' && startDate && endDate) {
        query += `&fromDate=${startDate}&toDate=${endDate}`;
      }
      if (selectedProject !== 'all') query += `&projectId=${selectedProject}`;

      const res = await API.get(`/companies/${activeCompany.id}/dashboard/stats${query}`);
      if (res.data.success) setData(res.data);
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      hasLoadedOnceRef.current = true;
      setLoading(false);
      setChartFetching(false);
    }
  }, [activeCompany, graphFilter, startDate, endDate, selectedProject]);

  useEffect(() => {
    if (graphFilter === 'custom' && (!startDate || !endDate)) return;
    fetchDashboardStats();
  }, [fetchDashboardStats]);

  const stats = data?.stats || {};
  const rawChartData = data?.chartData || {};
  const projects = data?.projects || [];
  const role = data?.role || 'EMPLOYEE';

  const processedPerformanceData = useMemo(() => {
    if (!Array.isArray(rawChartData.performance)) return [];
    return rawChartData.performance.map(item => ({
      ...item,
      label: item.label || '',
      completed: Number(item.completed || 0),
      created: Number(item.created || 0),
      rejected: Number(item.rejected || 0),
    }));
  }, [rawChartData.performance]);

  const selectedProjectName = useMemo(() => {
    if (selectedProject === 'all') return 'All Projects';
    return projects.find(p => p.id === selectedProject)?.name || 'Project';
  }, [selectedProject, projects]);

  const chartTotals = useMemo(() =>
    processedPerformanceData.reduce(
      (acc, d) => ({ completed: acc.completed + d.completed, created: acc.created + d.created, rejected: acc.rejected + d.rejected }),
      { completed: 0, created: 0, rejected: 0 }
    ),
    [processedPerformanceData]
  );

  if (loading) return (
    <div className="space-y-3 sm:space-y-5 animate-pulse max-w-[1600px] mx-auto">
      <div className="h-24 sm:h-28 rounded-2xl sm:rounded-3xl bg-slate-200" />
      <div className="h-32 sm:h-24 rounded-2xl bg-slate-100" />
      <div className="h-10 sm:h-12 rounded-2xl bg-slate-100" />
      <div className="h-64 sm:h-80 rounded-2xl bg-slate-100" />
    </div>
  );

  const isAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(role);
  const taskCompletionRate = stats.taskCompletionRate || 0;

  const kpiCards = [
    {
      label: 'Active Tasks',
      value: stats.activeTasks ?? 0,
      icon: Activity,
      iconBg: 'bg-blue-50', iconColor: 'text-blue-600',
      sub: `${stats.completedTasksCount ?? 0} done · ${stats.totalTasks ?? 0} total`,
    },
    {
      label: 'Completion Rate',
      value: `${taskCompletionRate}%`,
      icon: Target,
      iconBg: 'bg-[#a3e635]/15', iconColor: 'text-[#3f6212]',
      sub: `${stats.completedTasksCount ?? 0} of ${stats.totalTasks ?? 0} tasks`,
      accent: taskCompletionRate,
    },
    {
      label: '1st-Pass Approval',
      value: `${stats.firstTimeApprovalRate ?? 0}%`,
      icon: Award,
      iconBg: 'bg-purple-50', iconColor: 'text-purple-600',
      sub: 'Approved 1st try',
      accent: stats.firstTimeApprovalRate,
    },
    {
      label: 'Avg Resolution',
      value: (stats.avgResolutionHours ?? 0) > 0 ? `${stats.avgResolutionHours}h` : '—',
      icon: Clock,
      iconBg: 'bg-amber-50', iconColor: 'text-amber-600',
      sub: 'Hours to complete',
    },
    {
      label: 'Review SLA Breaches',
      value: stats.reviewSlaBreaches ?? 0,
      icon: Zap,
      iconBg: (stats.reviewSlaBreaches ?? 0) > 0 ? 'bg-red-50' : 'bg-slate-100',
      iconColor: (stats.reviewSlaBreaches ?? 0) > 0 ? 'text-red-500' : 'text-slate-400',
      valueColor: (stats.reviewSlaBreaches ?? 0) > 0 ? 'text-red-600' : 'text-slate-900',
      sub: 'In review > 48 hours',
      isLastOnMobile: true,
    },
  ];

  const hasChartActivity = processedPerformanceData.some(d => d.completed > 0 || d.created > 0 || d.rejected > 0);

  return (
    <div className="animate-fade-in max-w-[1600px] mx-auto pb-4">
      {/* ── UNIFIED MOBILE & DESKTOP APP CANVAS ── */}
      <div className="ws-panel-container border border-slate-200/90 rounded-xl sm:rounded-2xl bg-white shadow-xs overflow-hidden">
        
        {/* 1. Header Command Bar */}
        <div className="bg-slate-900 text-white p-4 sm:p-6 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900 to-[#1a2410] opacity-90 pointer-events-none" />
          <div className="absolute top-0 right-0 w-48 sm:w-72 h-48 sm:h-72 bg-[#a3e635]/10 rounded-full -translate-y-1/3 translate-x-1/3 pointer-events-none blur-2xl animate-float-shimmer" />
          
          <div className="relative z-10 space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg sm:text-2xl font-black tracking-tight">
                  {timeGreeting}, {user?.name?.split(' ')[0]}
                </h1>
                {data?.company?.isVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#a3e635]/20 text-[#a3e635] border border-[#a3e635]/60 text-[10px] sm:text-xs font-black shadow-xs tracking-wide animate-pulse-glow hover:scale-105 transition-transform cursor-default select-none">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#a3e635] shrink-0 drop-shadow-[0_0_4px_rgba(163,230,53,0.8)]" />
                    <span className="drop-shadow-[0_0_4px_rgba(163,230,53,0.5)]">Verified</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 font-medium">
                Executive Analytics — <strong className="text-white">{activeCompany?.name}</strong>
              </p>
            </div>

            {/* Telemetry bar + Export button */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t border-slate-800/80 sm:border-none">
              <div className="flex items-center gap-2.5 px-2.5 py-1 rounded-lg sm:rounded-xl bg-white/5 border border-white/10 text-[10px] sm:text-xs font-semibold text-slate-300">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#a3e635]" />
                  {stats.completedTasksCount ?? 0} done
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                  {stats.activeTasks ?? 0} active
                </span>
                {(stats.overdueTasksCount ?? 0) > 0 && (
                  <span className="flex items-center gap-1 text-red-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                    {stats.overdueTasksCount} overdue
                  </span>
                )}
              </div>

              {isAdmin && (
                <button
                  onClick={() => exportCSV(rawChartData.teamMatrix || [])}
                  className="flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-white/10 text-white border border-white/20 hover:bg-white/20 transition-all shrink-0"
                >
                  <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> CSV
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2. Embedded Executive Telemetry Ribbon (2-column App Grid on Mobile) */}
        <div className="border-b border-slate-200/80 bg-white p-2.5 sm:p-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y-0 sm:divide-y-0 sm:divide-x divide-slate-100 gap-2 sm:gap-0">
            {kpiCards.map(k => <KpiCard key={k.label} {...k} />)}
          </div>
        </div>

        {/* 3. Control & Navigation Toolbar (Mobile App Segmented Control) */}
        <div className="p-3 sm:px-5 sm:py-3.5 bg-slate-50/90 border-b border-slate-200/80 space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:gap-3">
          
          {/* Segmented Control Bar on Mobile */}
          <div className="w-full sm:w-auto flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl sm:order-2 sm:ml-auto">
            {[
              { id: 'overview', label: 'Overview' },
              ...(isAdmin ? [{ id: 'team', label: 'Team Matrix' }, { id: 'health', label: 'System Health' }] : []),
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 sm:flex-none text-center px-3 py-1.5 sm:py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all ${activeTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Filter Dropdowns Grid */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto sm:order-1">
            <div className="relative">
              <select
                value={graphFilter}
                onChange={e => setGraphFilter(e.target.value)}
                className="w-full appearance-none pl-3 pr-7 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-white text-slate-800 border border-slate-200/90 shadow-2xs cursor-pointer focus:outline-none focus:border-slate-400 transition"
              >
                {GRAPH_FILTERS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {isAdmin && (
              <div className="relative">
                <select
                  value={selectedProject}
                  onChange={e => setSelectedProject(e.target.value)}
                  className="w-full appearance-none pl-3 pr-7 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-slate-900 text-white border border-slate-800 shadow-2xs cursor-pointer focus:outline-none transition"
                >
                  <option value="all">All Projects</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}
          </div>

          {graphFilter === 'custom' && (
            <div className="w-full mt-2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="flex-1 bg-transparent text-slate-700 text-xs font-bold focus:outline-none" />
              <span className="text-slate-300 font-bold">→</span>
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="flex-1 bg-transparent text-slate-700 text-xs font-bold focus:outline-none" />
            </div>
          )}
        </div>

        {/* 4. Main Section Area */}
        <div className="bg-white">

          {/* ── TAB: OVERVIEW ── */}
          {activeTab === 'overview' && (
            <div className="divide-y divide-slate-100">
              {/* Analytics Section: Velocity Chart + Stage Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">

                {/* Task Velocity Trend */}
                <div className="p-4 sm:p-6 lg:col-span-2 space-y-3 sm:space-y-4">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Task Velocity Trend</h2>
                      <p className="text-[10px] sm:text-xs text-slate-400 font-medium mt-0.5">
                        Created, completed & rejected — {selectedProjectName}
                      </p>
                    </div>
                    {hasChartActivity && (
                      <div className="flex items-center gap-2.5 text-[10px] sm:text-[11px] font-bold shrink-0">
                        <span className="flex items-center gap-1 text-[#3f6212]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#a3e635]" />{chartTotals.completed}
                        </span>
                        <span className="flex items-center gap-1 text-blue-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />{chartTotals.created}
                        </span>
                        {chartTotals.rejected > 0 && (
                          <span className="flex items-center gap-1 text-red-500">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />{chartTotals.rejected}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="h-52 sm:h-64 w-full min-w-0">
                    {chartFetching ? (
                      <div className="h-full flex items-center justify-center">
                        <div className="w-6 h-6 rounded-full border-2 border-[#a3e635] border-t-transparent animate-spin" />
                      </div>
                    ) : !hasChartActivity ? (
                      <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                        <TrendingUp className="w-8 h-8 sm:w-10 sm:h-10 text-slate-200" />
                        <p className="text-xs sm:text-sm font-bold text-slate-500">No task activity in this period</p>
                        <p className="text-[10px] sm:text-xs font-medium">Try a different date range or project</p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%" key={`${graphFilter}-${selectedProject}`}>
                        <AreaChart data={processedPerformanceData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="gCompleted" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#a3e635" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#a3e635" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="gCreated" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="gRejected" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                              <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                          <XAxis dataKey="label" stroke="#94a3b8" fontSize={9} tickLine={false} interval="preserveStartEnd" />
                          <YAxis stroke="#94a3b8" fontSize={9} tickLine={false} domain={[0, 'auto']} allowDecimals={false} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area type="monotone" dataKey="created" name="Created" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#gCreated)" dot={false} activeDot={{ r: 4 }} />
                          <Area type="monotone" dataKey="completed" name="Completed" stroke="#a3e635" strokeWidth={2.5} fillOpacity={1} fill="url(#gCompleted)" dot={false} activeDot={{ r: 4 }} />
                          <Area type="monotone" dataKey="rejected" name="Rejected" stroke="#ef4444" strokeWidth={1.5} strokeDasharray="4 2" fillOpacity={1} fill="url(#gRejected)" dot={false} activeDot={{ r: 4 }} />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-[10px] sm:text-[11px] font-bold text-slate-500 pt-2 border-t border-slate-100">
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-0.5 rounded-full bg-[#a3e635] inline-block" />Completed
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-0.5 rounded-full bg-blue-400 inline-block" />Created
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-0.5 border-t-2 border-dashed border-red-400 inline-block" style={{ display: 'inline-block', width: '10px' }} />Rejected
                    </span>
                  </div>
                </div>

                {/* Stage Distribution Donut */}
                <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
                  <div>
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Stage Distribution</h2>
                    <p className="text-[10px] sm:text-xs text-slate-400 font-medium mt-0.5">Current pipeline snapshot</p>
                  </div>

                  {(rawChartData.taskDistribution?.length ?? 0) > 0 ? (
                    <>
                      <div className="h-40 sm:h-44 w-full flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={rawChartData.taskDistribution}
                              cx="50%" cy="50%"
                              innerRadius={42} outerRadius={64}
                              paddingAngle={3}
                              dataKey="value"
                              strokeWidth={0}
                            >
                              {rawChartData.taskDistribution.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={STAGE_COLORS[entry.name] || PIE_COLORS[index % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{ borderRadius: 12, fontSize: 11, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}
                              itemStyle={{ fontWeight: 700 }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <DonutLegend data={rawChartData.taskDistribution} />
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-40 text-slate-400 gap-2">
                      <BarChart2 className="w-7 h-7 text-slate-200" />
                      <p className="text-xs font-semibold text-center">No tasks in this period</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Leaderboard Section */}
              {(rawChartData.productivity?.length ?? 0) > 0 && (
                <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Productivity Leaderboard</h2>
                      <p className="text-[10px] sm:text-xs text-slate-400 font-medium mt-0.5">Ranked by tasks completed</p>
                    </div>
                    <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      {rawChartData.productivity.length} members
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
                    {[...rawChartData.productivity]
                      .sort((a, b) => b.completed - a.completed)
                      .map((emp, idx) => {
                        const rate = emp.total > 0 ? Math.round((emp.completed / emp.total) * 100) : 0;
                        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
                        const initials = emp.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                        const colors = ['bg-violet-600', 'bg-blue-600', 'bg-emerald-600', 'bg-amber-600', 'bg-pink-600', 'bg-cyan-600'];
                        const isFirst = idx === 0;
                        return (
                          <div
                            key={emp.name}
                            className={`relative rounded-xl p-3 sm:p-4 border transition-all ${isFirst ? 'bg-gradient-to-br from-[#a3e635]/10 to-[#3f6212]/5 border-[#a3e635]/40' : 'bg-slate-50/50 border-slate-200/70 hover:bg-slate-50'}`}
                          >
                            <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3">
                              {medal
                                ? <span className="text-sm sm:text-base leading-none">{medal}</span>
                                : <span className="text-[9px] font-black text-slate-400 bg-white border border-slate-200 rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center">{idx + 1}</span>
                              }
                            </div>
                            <div className="flex items-center gap-2.5 mb-2 sm:mb-3">
                              {emp.avatar_url
                                ? <img src={emp.avatar_url} alt={emp.name} className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shrink-0 border border-slate-200" />
                                : <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full ${colors[idx % colors.length]} text-white text-[10px] sm:text-xs font-black flex items-center justify-center shrink-0`}>{initials}</div>
                              }
                              <div className="min-w-0 pr-6">
                                <p className="text-xs font-extrabold text-slate-900 truncate">{emp.name}</p>
                                <p className="text-[9px] sm:text-[10px] text-slate-400 font-semibold">{emp.completed} of {emp.total} done</p>
                              </div>
                            </div>
                            <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mb-1.5">
                              <div
                                className="h-full rounded-full transition-all duration-700"
                                style={{
                                  width: `${rate}%`,
                                  backgroundColor: isFirst ? '#a3e635' : rate >= 80 ? '#86efac' : rate >= 50 ? '#fbbf24' : '#94a3b8',
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400">Completion rate</span>
                              <span className={`text-[10px] sm:text-[11px] font-black ${rate >= 80 ? 'text-[#3f6212]' : rate >= 50 ? 'text-amber-600' : 'text-slate-500'}`}>{rate}%</span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── TAB: TEAM MATRIX ── */}
          {activeTab === 'team' && isAdmin && (
            <div className="divide-y divide-slate-100">
              <div className="p-4 sm:p-6 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Team Quality Matrix</h2>
                  <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5">Sortable performance breakdown</p>
                </div>
                <button
                  onClick={() => exportCSV(rawChartData.teamMatrix || [])}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-all shrink-0"
                >
                  <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> Export
                </button>
              </div>
              <SortableTable data={rawChartData.teamMatrix || []} />
            </div>
          )}

          {/* ── TAB: SYSTEM HEALTH ── */}
          {activeTab === 'health' && isAdmin && (
            <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div className="space-y-2 sm:space-y-3">
                <div className="pb-2 sm:pb-3 border-b border-slate-100">
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Department Health</h2>
                  <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5">Completion velocity by department</p>
                </div>
                <div>
                  {(rawChartData.deptHealth?.length ?? 0) > 0
                    ? rawChartData.deptHealth.map(d => (
                        <HealthBar key={d.id} label={d.name} rate={d.completionRate} isHighRisk={d.isHighRisk} effortTotal={d.effortTotal} />
                      ))
                    : <p className="text-xs text-slate-400 text-center py-8 font-medium">No department data for this period</p>
                  }
                </div>
              </div>

              <div className="space-y-2 sm:space-y-3">
                <div className="pb-2 sm:pb-3 border-b border-slate-100">
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">Project Health</h2>
                  <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5">Progress weighted by effort points</p>
                </div>
                <div>
                  {(rawChartData.projectHealth?.length ?? 0) > 0
                    ? rawChartData.projectHealth.map(p => (
                        <HealthBar key={p.id} label={p.name} rate={p.completionRate} isHighRisk={p.isHighRisk} effortTotal={p.effortTotal} />
                      ))
                    : <p className="text-xs text-slate-400 text-center py-8 font-medium">No project health data for this period</p>
                  }
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
