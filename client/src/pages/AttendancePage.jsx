import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Clock, Play, Square, User, Download, Search, Filter, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function AttendancePage() {
  const { activeCompany, user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clocking, setClocking] = useState(false);

  // Filters
  const [searchEmployee, setSearchEmployee] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Live timer for currently clocked in user
  const [liveSeconds, setLiveSeconds] = useState(0);

  const todayStr = new Date().toISOString().split('T')[0];
  // Find current user's active/today log (either today's log or any open clock-in)
  const myTodayLog = logs.find(l => l.user_id === user?.id && (!l.clock_out && l.clock_in || l.date === todayStr));
  const isClockedIn = Boolean(myTodayLog && myTodayLog.clock_in && !myTodayLog.clock_out);

  const fetchAttendance = useCallback(async () => {
    if (!activeCompany) return;
    try {
      let queryParams = `?search=${encodeURIComponent(searchEmployee)}`;
      if (dateFrom && dateTo) {
        queryParams += `&dateFrom=${dateFrom}&dateTo=${dateTo}`;
      }

      const res = await API.get(`/companies/${activeCompany.id}/attendance${queryParams}`);
      if (res.data.success) {
        setLogs(res.data.attendances || []);
      }
    } catch (err) {
      console.error('Error loading attendance logs:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany, searchEmployee, dateFrom, dateTo]);

  useEffect(() => {
    setLoading(true);
    fetchAttendance();
  }, [fetchAttendance]);

  // Live timer tick every second while clocked in
  useEffect(() => {
    let timer = null;
    if (isClockedIn && myTodayLog?.clock_in) {
      const clockInTime = new Date(myTodayLog.clock_in).getTime();

      const updateTimer = () => {
        const now = new Date().getTime();
        const diff = Math.max(0, Math.floor((now - clockInTime) / 1000));
        setLiveSeconds(diff);
      };

      updateTimer();
      timer = setInterval(updateTimer, 1000);
    } else {
      setLiveSeconds(0);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isClockedIn, myTodayLog?.clock_in]);

  const formatTimer = (totalSec) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleClockIn = async () => {
    setClocking(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/clock-in`);
      if (res.data.success) {
        toast.success('Clocked in successfully.');
        fetchAttendance();
      }
    } catch (err) {
      console.error('Clock in error:', err);
      toast.error(err.response?.data?.message || 'Clock in failed.');
    } finally {
      setClocking(false);
    }
  };

  const handleClockOut = async () => {
    setClocking(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/clock-out`);
      if (res.data.success) {
        toast.success('Clocked out successfully.');
        fetchAttendance();
      }
    } catch (err) {
      console.error('Clock out error:', err);
      toast.error(err.response?.data?.message || 'Clock out failed.');
    } finally {
      setClocking(false);
    }
  };

  const handleExportCSV = () => {
    if (logs.length === 0) {
      toast.error('No attendance data to export.');
      return;
    }

    const headers = ['Employee Name', 'Date', 'Clock In', 'Clock Out', 'Duration (min)', 'Status', 'Auto Closed'];

    const rows = logs.map(log => {
      const name = log.profiles?.name || 'Unknown';
      const date = log.date || '';
      const clockIn = log.clock_in ? new Date(log.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
      const clockOut = log.clock_out ? new Date(log.clock_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Still Clocked In';
      const duration = log.duration_minutes || 0;
      const status = log.status || 'PRESENT';
      const autoClosed = log.auto_closed ? 'Yes' : 'No';
      return [name, date, clockIn, clockOut, duration, status, autoClosed];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeCompany?.name || 'WorkSphere'}_Attendance_Report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Timesheet exported as CSV!');
  };

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-[1600px] mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Attendance & Time Tracker</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Track precise clock-in/out timestamps with live timer & automatic day-end closing for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        {/* Live Timer & Main Clock Action */}
        <div className="shrink-0 flex items-center gap-3">
          {isClockedIn && (
            <div className="px-4 py-2 rounded-2xl bg-slate-900 text-[#a3e635] font-mono font-black text-sm flex items-center gap-2 shadow-md">
              <span className="w-2.5 h-2.5 rounded-full bg-[#a3e635] animate-ping" />
              <span>{formatTimer(liveSeconds)}</span>
            </div>
          )}

          {isClockedIn ? (
            <button
              onClick={handleClockOut}
              disabled={clocking}
              className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-md transition disabled:opacity-50"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>{clocking ? 'Clocking Out...' : 'Clock Out'}</span>
            </button>
          ) : (
            <button
              onClick={handleClockIn}
              disabled={clocking}
              className="ws-btn-primary py-2.5 px-5 text-xs flex items-center gap-2 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{clocking ? 'Clocking In...' : 'Clock In'}</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold text-xs flex items-center gap-2 shadow-xs transition"
          >
            <Download className="w-3.5 h-3.5 text-[#3f6212]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Bar: Employee search & Date Range */}
      <div className="ws-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchEmployee}
            onChange={e => setSearchEmployee(e.target.value)}
            placeholder="Search employee by name..."
            className="ws-input pl-9 text-xs"
          />
        </div>

        <div>
          <input
            type="date"
            value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            placeholder="From Date"
            className="ws-input text-xs"
          />
        </div>

        <div>
          <input
            type="date"
            value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            placeholder="To Date"
            className="ws-input text-xs"
          />
        </div>
      </div>

      {/* Logs Table */}
      <div className="ws-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="p-4">Employee</th>
                <th className="p-4">Date</th>
                <th className="p-4">Clock In (HH:MM:SS)</th>
                <th className="p-4">Clock Out (HH:MM:SS)</th>
                <th className="p-4">Duration</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400 font-medium text-xs">
                    No attendance records found for the selected criteria.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const emp = log.profiles || {};
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4 font-bold text-slate-900 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {emp.avatar_url ? (
                            <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            emp.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                          )}
                        </div>
                        <span>{emp.name || 'Employee'}</span>
                      </td>
                      <td className="p-4 text-slate-600 font-mono text-xs">{log.date}</td>
                      <td className="p-4 font-mono font-bold text-emerald-600 text-xs">
                        {log.clock_in ? new Date(log.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
                      </td>
                      <td className="p-4 font-mono font-bold text-red-600 text-xs">
                        {log.clock_out ? new Date(log.clock_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
                      </td>
                      <td className="p-4 font-extrabold font-mono text-slate-900 text-xs">
                        {log.duration_minutes ? `${log.duration_minutes} mins` : '—'}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className={`ws-badge ${log.clock_out ? 'ws-badge-gray' : 'ws-badge-neon'}`}>
                            {log.clock_out ? 'COMPLETED' : 'PRESENT'}
                          </span>
                          {log.auto_closed && (
                            <span className="ws-badge ws-badge-amber text-[9px]" title="Auto-closed at midnight">
                              Auto-closed
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
