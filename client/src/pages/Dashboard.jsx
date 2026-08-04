import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Users, FolderKanban, CheckCircle2, AlertCircle, ShieldCheck, Calendar, ChevronDown
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, CartesianGrid, BarChart, Bar, Legend
} from 'recharts';
import { StatSkeleton } from '../components/SkeletonLoader';

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#8b5cf6', '#a3e635', '#ef4444'];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="p-3 rounded-2xl bg-slate-900/95 border border-slate-800 text-xs shadow-2xl backdrop-blur-md text-white space-y-1.5">
        <p className="text-slate-400 font-semibold tracking-wide uppercase text-[10px]">{label}</p>
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
            <p className="font-black text-sm" style={{ color: p.color }}>
              {p.value} {p.name}
            </p>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const GRAPH_FILTERS = [
  { id: 'last_week', label: 'Last Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_year', label: 'Last Year' },
  { id: 'custom', label: 'Custom Range' },
];

const STATS = [
  {
    key: 'totalProjects',
    label: 'Total Projects',
    icon: FolderKanban,
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-700',
    valueColor: 'text-slate-900',
    sub: (s) => `${s.completedProjects || 0} completed`,
  },
  {
    key: 'totalTasks',
    label: 'Total Tasks',
    icon: CheckCircle2,
    iconBg: 'bg-[#a3e635]/20',
    iconColor: 'text-[#3f6212]',
    valueColor: 'text-slate-900',
    sub: (s) => `${s.completedTasksCount || 0} completed • ${s.pendingTasks || 0} pending`,
  },
  {
    key: 'overdueTasksCount',
    label: 'Overdue Tasks',
    icon: AlertCircle,
    iconBg: 'bg-red-100',
    iconColor: 'text-red-700',
    valueColor: 'text-red-600',
    sub: () => 'Requires immediate attention',
  },
  {
    key: 'totalEmployees',
    label: 'Active Employees',
    icon: Users,
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-700',
    valueColor: 'text-slate-900',
    sub: (s) => `${s.todayAttendanceCount || 0} present today`,
    fallback: 1,
  },
];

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
      else setChartFetching(true); // clear chart while re-fetching

      let query = `?range=${graphFilter}`;
      if (graphFilter === 'custom' && startDate && endDate) {
        query += `&fromDate=${startDate}&toDate=${endDate}`;
      }
      if (selectedProject !== 'all') {
        query += `&projectId=${selectedProject}`;
      }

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

  const processedPerformanceData = useMemo(() => {
    if (!rawChartData.performance || !Array.isArray(rawChartData.performance)) return [];
    return rawChartData.performance.map((item) => ({
      ...item,
      label: item.label || '',
      completed: Number(item.completed || 0),
      created: Number(item.created || 0),
    }));
  }, [rawChartData.performance]);

  const selectedProjectName = useMemo(() => {
    if (selectedProject === 'all') return 'All Projects';
    return projects.find(p => p.id === selectedProject)?.name || 'Project';
  }, [selectedProject, projects]);

  if (loading) {
    return <StatSkeleton count={4} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in max-w-[1600px] mx-auto">
      {/* Hero Header */}
      <div className="p-6 rounded-3xl bg-slate-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              {timeGreeting}, {user?.name?.split(' ')[0]}
            </h1>
            {data?.company?.isVerified && (
              <span className="ws-badge ws-badge-neon text-[9px] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#3f6212]" />
                Verified
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 font-medium">
            Here's the real-time operational overview for <strong className="text-white">{activeCompany?.name}</strong>
          </p>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="ws-card overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {STATS.map(({ key, label, icon: Icon, iconBg, iconColor, valueColor, sub, fallback }) => (
            <div key={key} className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</span>
                <div className={`p-2 rounded-xl ${iconBg} ${iconColor}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className={`text-3xl font-black tracking-tight ${valueColor}`}>{stats[key] || fallback || 0}</p>
              <p className="text-[11px] text-slate-500 font-semibold">{sub(stats)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Analytics Grid */}
      <div className="ws-card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          
          {/* Main Area Chart */}
          <div className="p-4 sm:p-6 lg:col-span-2 space-y-4">
            {/* Chart Header — fully responsive */}
            <div className="space-y-3 pb-3 border-b border-slate-100">
              {/* Title row */}
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Task Completion Trend</h2>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  Tasks created vs completed — {selectedProjectName}
                </p>
              </div>

              {/* Controls row — two dropdowns side by side, always full-width on mobile */}
              <div className="flex items-center gap-2">
                {/* Time range dropdown */}
                <div className="relative flex-1">
                  <select
                    value={graphFilter}
                    onChange={e => setGraphFilter(e.target.value)}
                    className="w-full appearance-none pl-3 pr-8 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer focus:outline-none focus:border-slate-400 transition"
                  >
                    {GRAPH_FILTERS.map(f => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Project dropdown */}
                <div className="relative flex-1">
                  <select
                    value={selectedProject}
                    onChange={e => setSelectedProject(e.target.value)}
                    className="w-full appearance-none pl-3 pr-8 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white border border-slate-700 cursor-pointer focus:outline-none transition"
                  >
                    <option value="all">All Projects</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Custom date pickers — shown below as full-width row */}
              {graphFilter === 'custom' && (
                <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="flex-1 bg-transparent text-slate-700 text-xs font-bold focus:outline-none min-w-0"
                  />
                  <span className="text-slate-300 font-bold">→</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="flex-1 bg-transparent text-slate-700 text-xs font-bold focus:outline-none min-w-0"
                  />
                </div>
              )}
            </div>

            {/* Performance Graph */}
            <div className="h-64 w-full min-w-0">
              {chartFetching ? (
                <div className="h-full flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border-2 border-[#a3e635] border-t-transparent animate-spin" />
                </div>
              ) : processedPerformanceData.length === 0 || processedPerformanceData.every(d => d.completed === 0 && d.created === 0) ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                  <CheckCircle2 className="w-10 h-10 text-slate-200" />
                  <p className="text-sm font-bold text-slate-500">No task activity in this period</p>
                  <p className="text-xs font-medium">Try selecting a different date range or project</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%" key={`${graphFilter}-${selectedProject}`}>
                  <AreaChart data={processedPerformanceData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#a3e635" stopOpacity={0.35}/>
                        <stop offset="95%" stopColor="#a3e635" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorCreated" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      fontSize={10}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={10}
                      tickLine={false}
                      domain={[0, 'auto']}
                      allowDecimals={false}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="created"
                      name="Created"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorCreated)"
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke="#3f6212"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorCompleted)"
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 text-[11px] font-bold text-slate-500">
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full bg-[#3f6212] inline-block" /> Completed</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full bg-blue-400 inline-block" /> Created</span>
            </div>
          </div>

          {/* Status Breakdown Pie Chart */}
          <div className="p-6 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Task Status Breakdown</h2>
              <p className="text-xs text-slate-400 font-medium">Real task state distribution</p>
            </div>

            <div className="h-56 w-full flex items-center justify-center min-w-0">
              {rawChartData.taskDistribution?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={rawChartData.taskDistribution}
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {rawChartData.taskDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-xs text-slate-400 font-medium">No task distribution data yet.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              {rawChartData.taskDistribution?.map((item, idx) => (
                <div key={item.name} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  <span className="text-[11px] font-bold text-slate-700 truncate">{item.name}: <strong>{item.value}</strong></span>
                </div>
              ))}
            </div>
          </div>
        </div>


        {/* Productivity Leaderboard */}
        {rawChartData.productivity?.length > 0 && (
          <div className="p-6 border-t border-slate-100">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Employee Productivity Leaderboard</h2>
                <p className="text-xs text-slate-400 font-medium mt-0.5">Ranked by tasks completed</p>
              </div>
              <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-full">
                {rawChartData.productivity.length} members
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {rawChartData.productivity
                .sort((a, b) => b.completed - a.completed)
                .map((emp, idx) => {
                  const rate = emp.total > 0 ? Math.round((emp.completed / emp.total) * 100) : 0;
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
                  const initials = emp.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  const avatarColors = [
                    'bg-violet-600', 'bg-blue-600', 'bg-emerald-600', 'bg-amber-600',
                    'bg-pink-600', 'bg-cyan-600', 'bg-orange-600', 'bg-teal-600',
                  ];
                  const avatarColor = avatarColors[idx % avatarColors.length];

                  return (
                    <div
                      key={emp.name}
                      className={`relative rounded-2xl p-4 border transition-all ${
                        idx === 0
                          ? 'bg-gradient-to-br from-[#a3e635]/10 to-[#3f6212]/5 border-[#a3e635]/40 shadow-sm'
                          : 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      {/* Rank badge */}
                      <div className="absolute top-3 right-3">
                        {medal ? (
                          <span className="text-base leading-none">{medal}</span>
                        ) : (
                          <span className="text-[10px] font-black text-slate-400 bg-white border border-slate-200 rounded-full w-5 h-5 flex items-center justify-center">
                            {idx + 1}
                          </span>
                        )}
                      </div>

                      {/* Avatar + Name */}
                      <div className="flex items-center gap-3 mb-3">
                        {emp.avatar_url ? (
                          <img
                            src={emp.avatar_url}
                            alt={emp.name}
                            className="w-9 h-9 rounded-full object-cover shrink-0 shadow-sm border border-slate-200"
                          />
                        ) : (
                          <div className={`w-9 h-9 rounded-full ${avatarColor} text-white text-xs font-black flex items-center justify-center shrink-0 shadow-sm`}>
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">{emp.name}</p>
                          <p className="text-[10px] text-slate-400 font-semibold">{emp.completed} of {emp.total} done</p>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mb-2">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${idx === 0 ? 'bg-[#a3e635]' : 'bg-slate-400'}`}
                          style={{ width: `${rate}%` }}
                        />
                      </div>

                      {/* Rate label */}
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400">Completion rate</span>
                        <span className={`text-[11px] font-black ${
                          rate >= 80 ? 'text-[#3f6212]' : rate >= 50 ? 'text-amber-600' : 'text-slate-500'
                        }`}>
                          {rate}%
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}