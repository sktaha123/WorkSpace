import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Users, FolderKanban, CheckCircle2, AlertCircle, ShieldCheck, Calendar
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
      <div className="p-3 rounded-2xl bg-slate-900/95 border border-slate-800 text-xs shadow-2xl backdrop-blur-md text-white space-y-1">
        <p className="text-slate-400 font-semibold tracking-wide uppercase text-[10px]">{label}</p>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#a3e635]" />
          <p className="text-[#a3e635] font-black text-sm">
            {payload[0].value} Tasks
          </p>
        </div>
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
  const [timeGreeting, setTimeGreeting] = useState('Good morning');

  const [graphFilter, setGraphFilter] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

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

      let query = `?range=${graphFilter}`;
      if (graphFilter === 'custom' && startDate && endDate) {
        query += `&fromDate=${startDate}&toDate=${endDate}`;
      }

      const res = await API.get(`/companies/${activeCompany.id}/dashboard/stats${query}`);
      if (res.data.success) setData(res.data);
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      hasLoadedOnceRef.current = true;
      setLoading(false);
    }
  }, [activeCompany, graphFilter, startDate, endDate]);

  useEffect(() => {
    if (graphFilter === 'custom' && (!startDate || !endDate)) return;
    fetchDashboardStats();
  }, [fetchDashboardStats, graphFilter, startDate, endDate]);

  const stats = data?.stats || {};
  const rawChartData = data?.chartData || {};

  const processedPerformanceData = useMemo(() => {
    if (!rawChartData.performance || !Array.isArray(rawChartData.performance)) {
      return [];
    }

    return rawChartData.performance.map((item) => ({
      ...item,
      label: item.label || item.month || item.day || item.date || '',
      completed: Number(item.completed || 0),
    }));
  }, [rawChartData.performance]);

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
          <div className="p-6 lg:col-span-2 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Task Performance Trend</h2>
                <p className="text-xs text-slate-400 font-medium">Created vs Completed tasks over time</p>
              </div>

              {/* Filter Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                {GRAPH_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setGraphFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                      graphFilter === f.id
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}

                {/* Custom Date Pickers */}
                {graphFilter === 'custom' && (
                  <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 ml-1 shrink-0" />
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="bg-transparent text-slate-700 text-xs focus:outline-none"
                    />
                    <span className="text-slate-400">-</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="bg-transparent text-slate-700 text-xs focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Performance Graph */}
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" key={graphFilter}>
                <AreaChart data={processedPerformanceData}>
                  <defs>
                    <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a3e635" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#a3e635" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="label" 
                    stroke="#94a3b8" 
                    fontSize={11} 
                    tickLine={false} 
                    interval="preserveStartEnd"
                  />
                  <YAxis 
                    stroke="#94a3b8" 
                    fontSize={11} 
                    tickLine={false} 
                    domain={[0, 'auto']} 
                    allowDecimals={false}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area 
                    type="monotone" 
                    dataKey="completed" 
                    stroke="#3f6212" 
                    strokeWidth={3} 
                    fillOpacity={1} 
                    fill="url(#colorCompleted)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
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
          <div className="p-6 space-y-4 border-t border-slate-100">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Employee Productivity Leaderboard</h2>
              <p className="text-xs text-slate-400 font-medium">Tasks completed per team member</p>
            </div>

            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rawChartData.productivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} domain={[0, 'auto']} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Total Tasks" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#a3e635" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}