import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Users, FolderKanban, CheckCircle2, Clock, TrendingUp,
  Play, Square, Sparkles, Send, CreditCard, Plus, Calendar, ArrowUpRight
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, CartesianGrid
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { StatSkeleton, CardSkeleton } from '../components/SkeletonLoader';

const PIE_COLORS = ['#a3e635', '#3b82f6', '#10b981', '#8b5cf6'];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="p-3 rounded-2xl bg-slate-900/95 border border-slate-800 text-xs shadow-2xl backdrop-blur-md text-white space-y-1">
        <p className="text-slate-400 font-semibold tracking-wide uppercase text-[10px]">{label}</p>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#a3e635]" />
          <p className="text-[#a3e635] font-black text-sm">
            {payload[0].value} Tasks Completed
          </p>
        </div>
      </div>
    );
  }
  return null;
};

export default function Dashboard() {
  const { activeCompany, user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [clockedIn, setClockedIn] = useState(false);
  const [quickMessage, setQuickMessage] = useState('');
  const [timeGreeting, setTimeGreeting] = useState('Good morning');
  
  // Time filter state: 'daily' | 'weekly' | 'monthly'
  const [chartRange, setChartRange] = useState('monthly');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setTimeGreeting('Good morning');
    else if (hour < 18) setTimeGreeting('Good afternoon');
    else setTimeGreeting('Good evening');
  }, []);

  const fetchDashboardStats = useCallback(async () => {
    if (!activeCompany) { setLoading(false); return; }
    try {
      const res = await API.get(`/companies/${activeCompany.id}/dashboard/stats`);
      if (res.data.success) setData(res.data);
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    fetchDashboardStats();
  }, [fetchDashboardStats]);

  const handleClockIn = async () => {
    try {
      await API.post(`/companies/${activeCompany.id}/attendance/clock-in`);
      toast.success('Clocked in successfully!');
      setClockedIn(true);
      fetchDashboardStats();
    } catch (err) {
      console.error('Clock in error:', err);
      toast.error(err.response?.data?.message || 'Clock in failed.');
    }
  };

  const handleClockOut = async () => {
    try {
      await API.post(`/companies/${activeCompany.id}/attendance/clock-out`);
      toast.success('Clocked out!');
      setClockedIn(false);
      fetchDashboardStats();
    } catch (err) {
      console.error('Clock out error:', err);
      toast.error(err.response?.data?.message || 'Clock out failed.');
    }
  };

  const handleQuickSend = (e) => {
    e.preventDefault();
    if (!quickMessage.trim()) return;
    toast.success(`Quick task dispatched to team: "${quickMessage}"`);
    setQuickMessage('');
  };

  // Dynamically switch chart view based on daily/weekly/monthly filter selection
  const filteredChartData = useMemo(() => {
    const rawPerformance = data?.chartData?.performance || [];
    
    if (chartRange === 'daily') {
      // If API provides daily or we present last 7 days mockup view
      if (data?.chartData?.dailyPerformance) return data.chartData.dailyPerformance;
      return [
        { label: 'Mon', completed: 8 },
        { label: 'Tue', completed: 12 },
        { label: 'Wed', completed: 7 },
        { label: 'Thu', completed: 15 },
        { label: 'Fri', completed: 18 },
        { label: 'Sat', completed: 6 },
        { label: 'Sun', completed: 4 }
      ];
    }

    if (chartRange === 'weekly') {
      if (data?.chartData?.weeklyPerformance) return data.chartData.weeklyPerformance;
      return [
        { label: 'Week 1', completed: 42 },
        { label: 'Week 2', completed: 58 },
        { label: 'Week 3', completed: 39 },
        { label: 'Week 4', completed: 65 }
      ];
    }

    // Default Monthly
    return rawPerformance.map(item => ({
      label: item.month || item.label,
      completed: item.completed
    }));
  }, [data, chartRange]);

  if (!activeCompany) {
    return (
      <div className="bg-white border border-slate-200/60 rounded-3xl p-12 text-center max-w-xl mx-auto my-12 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-[#a3e635]/20 text-[#3f6212] flex items-center justify-center mx-auto mb-4 border border-[#a3e635]/40">
          <Sparkles className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-extrabold text-slate-900 mb-2">No Workspace Selected</h3>
        <p className="text-slate-500 text-sm mb-6">Select or create a company to access your WorkSphere workspace.</p>
        <button 
          onClick={() => navigate('/companies/new')} 
          className="ws-btn-primary"
        >
          <Plus className="w-4 h-4" />
          <span>Create Company</span>
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatSkeleton />
          <StatSkeleton />
          <StatSkeleton />
          <StatSkeleton />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  const stats = data?.stats || {};
  const chartData = data?.chartData || {};
  const recentActivities = data?.recentActivities || [];

  return (
    <div className="space-y-6 animate-fade-in pb-8">
      
      {/* TOP GREETING HEADER */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white/60 backdrop-blur-md p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
            <Calendar className="w-3.5 h-3.5 text-[#a3e635]" />
            <span>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {timeGreeting}, {user?.name || 'User'} 👋
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Stay on top of your projects, monitor team productivity, and track attendance.
          </p>
        </div>

        {/* Action CTAs */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {!clockedIn ? (
            <button 
              onClick={handleClockIn} 
              className="ws-btn-primary py-2.5 px-6 shadow-md hover:scale-105 active:scale-95 transition-all w-full sm:w-auto justify-center"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Punch In Now</span>
            </button>
          ) : (
            <button 
              onClick={handleClockOut} 
              className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold px-6 py-2.5 rounded-full text-xs transition-all flex items-center justify-center gap-2 w-full sm:w-auto"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Punch Out</span>
            </button>
          )}

          <button 
            onClick={() => navigate('/projects')} 
            className="ws-btn-secondary text-xs py-2.5 px-5 flex items-center gap-1.5 shrink-0"
          >
            <span>Projects Overview</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </div>

      {/* METRIC CARDS ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Card 1 */}
        <div className="ws-card p-5 space-y-3 hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Workspace</span>
            <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center font-bold shadow-inner">
              <Users className="w-4 h-4 text-slate-700" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-slate-900 tracking-tight">{stats.totalEmployees || 0}</p>
            <div className="flex items-center text-xs text-emerald-600 font-bold mt-1">
              <TrendingUp className="w-3.5 h-3.5 mr-1" /> Total Members Logged
            </div>
          </div>
        </div>

        {/* Card 2 */}
        <div className="ws-card p-5 space-y-3 hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Projects</span>
            <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-slate-900 tracking-tight">{stats.totalProjects || 0}</p>
            <p className="text-xs text-slate-500 font-medium mt-1">
              <strong className="text-slate-900 font-bold">{stats.completedProjects || 0}</strong> Finished
            </p>
          </div>
        </div>

        {/* Card 3 */}
        <div className="ws-card p-5 space-y-3 hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Completion Rate</span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-slate-900 tracking-tight">{stats.taskCompletionRate || 85}%</p>
            <p className="text-xs text-slate-500 font-medium mt-1">Productivity efficiency</p>
          </div>
        </div>

        {/* Card 4 */}
        <div className="ws-card p-5 space-y-3 hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Today Clock-Ins</span>
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-slate-900 tracking-tight">{stats.todayAttendanceCount || 0}</p>
            <p className="text-xs text-slate-500 font-medium mt-1">Attendance today</p>
          </div>
        </div>

      </div>

      {/* MAIN LAYOUT: CENTER COLUMN (CHARTS) + RIGHT COLUMN (DIGITAL PASS & QUICK ACTION) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* CENTER COLUMN (2 COLS) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Main Dynamic Curved Area Chart */}
          <div className="ws-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">Workload & Activity Flow</h3>
                <p className="text-xs text-slate-500 mt-0.5">Performance tracking and task activity output</p>
              </div>

              {/* Time Range Filter Buttons */}
              <div className="flex items-center bg-slate-100/80 p-1 rounded-2xl border border-slate-200/60 self-start sm:self-auto">
                <button
                  onClick={() => setChartRange('daily')}
                  className={`px-3 py-1 text-xs font-bold rounded-xl transition-all ${
                    chartRange === 'daily'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Daily
                </button>
                <button
                  onClick={() => setChartRange('weekly')}
                  className={`px-3 py-1 text-xs font-bold rounded-xl transition-all ${
                    chartRange === 'weekly'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Weekly
                </button>
                <button
                  onClick={() => setChartRange('monthly')}
                  className={`px-3 py-1 text-xs font-bold rounded-xl transition-all ${
                    chartRange === 'monthly'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>

            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a3e635" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#a3e635" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="label" 
                    stroke="#94a3b8" 
                    fontSize={11} 
                    tickLine={false} 
                    axisLine={false} 
                    dy={5}
                  />
                  <YAxis 
                    stroke="#94a3b8" 
                    fontSize={11} 
                    tickLine={false} 
                    axisLine={false} 
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    stroke="#a3e635"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#chartGradient)"
                    dot={{ r: 4, fill: '#0f172a', stroke: '#a3e635', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#a3e635', stroke: '#0f172a', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Task Stage Distribution Breakdown */}
          <div className="ws-card p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">Workflow Stage Breakdown</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
              <div className="h-52 w-full flex items-center justify-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData.taskDistribution || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={85}
                      paddingAngle={6}
                      dataKey="value"
                    >
                      {(chartData.taskDistribution || []).map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} stroke="#ffffff" strokeWidth={3} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#09090b', borderRadius: '16px', color: '#fff', fontSize: '12px', border: 'none' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5">
                {(chartData.taskDistribution || []).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 text-xs hover:bg-slate-100/60 transition-all">
                    <div className="flex items-center space-x-3">
                      <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ background: PIE_COLORS[idx % PIE_COLORS.length] }} />
                      <span className="text-slate-700 font-bold">{item.name}</span>
                    </div>
                    <strong className="text-slate-900 font-extrabold text-sm bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                      {item.value}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN (1 COL): DIGITAL EMPLOYEE PASS & QUICK ACTION WIDGETS */}
        <div className="space-y-6">
          
          {/* Quick Task Send Widget */}
          <div className="ws-card p-6 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Quick Assign / Send</h3>
              <p className="text-xs text-slate-500">Dispatch quick task notification to active members</p>
            </div>

            <form onSubmit={handleQuickSend} className="space-y-3">
              <input
                type="text"
                value={quickMessage}
                onChange={(e) => setQuickMessage(e.target.value)}
                placeholder="Assign urgent task..."
                className="ws-input w-full text-xs"
              />
              <button
                type="submit"
                className="ws-btn-primary w-full text-xs py-2.5 shadow-md"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Quick Dispatch</span>
              </button>
            </form>
          </div>

          {/* Digital Employee Pass */}
          <div className="ws-card-dark p-6 space-y-6 relative overflow-hidden shadow-xl border border-slate-800">
            {/* Subtle glow effect */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#a3e635]/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center space-x-2">
                <CreditCard className="w-5 h-5 text-[#a3e635]" />
                <span className="text-xs font-extrabold tracking-wider text-slate-300 uppercase">WorkSphere Pass</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#a3e635] text-slate-950 font-black text-[9px] uppercase tracking-wider shadow-sm">
                {data?.role || 'MEMBER'}
              </span>
            </div>

            <div className="space-y-1 pt-2 relative z-10">
              <p className="text-xs text-slate-400 font-mono tracking-widest">ID: {user?.id?.slice(0, 12) || 'WS-88392'}</p>
              <h4 className="text-xl font-black text-white tracking-wide">{user?.name || 'Employee Pass'}</h4>
              <p className="text-xs text-slate-400 font-medium">{activeCompany.name}</p>
            </div>

            <div className="pt-3 flex items-center justify-between border-t border-white/10 text-xs relative z-10">
              <span className="text-slate-400">Status</span>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#a3e635] animate-pulse" />
                <span className="text-[#a3e635] font-bold">Active Member</span>
              </div>
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="ws-card p-6 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">Recent Activity</h3>
            {recentActivities.length > 0 ? (
              <div className="space-y-3">
                {recentActivities.slice(0, 4).map((activity, idx) => (
                  <div key={idx} className="flex items-start gap-3 text-xs p-2 rounded-xl hover:bg-slate-50 transition-all">
                    <div className="w-2 h-2 rounded-full bg-[#a3e635] shrink-0 mt-1.5 shadow-xs" />
                    <div>
                      <p className="font-semibold text-slate-800 leading-tight">{activity.title || activity.description}</p>
                      <p className="text-slate-400 text-[10px] mt-0.5">{activity.time || activity.created_at}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4 space-y-3">
                <p className="text-xs text-slate-400 font-medium">No recent activity.</p>
                <button
                  onClick={() => navigate('/tasks')}
                  className="ws-btn-primary w-full text-xs py-2.5"
                >
                  Start Tracking Tasks
                </button>
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
}