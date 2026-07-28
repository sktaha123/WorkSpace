import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Clock, Play, Square, User, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function AttendancePage() {
  const { activeCompany, user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clocking, setClocking] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const myTodayLog = logs.find(l => (l.user_id === user?.id || l.user_id === user?.id) && l.date === todayStr);
  const isClockedIn = myTodayLog && myTodayLog.clockIn && !myTodayLog.clockOut;

  const fetchAttendance = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/attendance/company-logs`);
      if (res.data.success) {
        setLogs(res.data.attendances || []);
      }
    } catch (err) {
      console.error('Error loading attendance logs:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchAttendance();
  }, [fetchAttendance]);

  const handleClockIn = async () => {
    setClocking(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/clock-in`);
      if (res.data.success) {
        toast.success('⏱️ Clocked in successfully!');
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
        toast.success('🛑 Clocked out successfully!');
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

    const headers = ['Employee Name', 'Date', 'Clock In', 'Clock Out', 'Duration (min)', 'Status'];

    const rows = logs.map(log => {
      const name = log.profiles?.name || log.employee_name || 'Unknown';
      const date = log.date || '';
      const clockIn = log.clock_in || log.clockIn
        ? new Date(log.clock_in || log.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      const clockOut = log.clock_out || log.clockOut
        ? new Date(log.clock_out || log.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Still Clocked In';
      const duration = log.duration_minutes || log.durationMinutes || 0;
      const status = log.status || 'PRESENT';
      return [name, date, clockIn, clockOut, duration, status];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const month = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }).replace(' ', '_');
    link.download = `${activeCompany?.name || 'WorkSphere'}_Timesheet_${month}.csv`;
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
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Attendance Logs & Reports</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Track daily clock in/out timestamps and duration logs for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        {/* Actions */}
        <div className="shrink-0 flex items-center gap-2">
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
          {/* Export CSV Button */}
          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold text-xs flex items-center gap-2 shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5 text-[#3f6212]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Logs Table / Cards Card */}
      <div className="ws-card overflow-hidden">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="p-4">Employee</th>
                <th className="p-4">Date</th>
                <th className="p-4">Clock In</th>
                <th className="p-4">Clock Out</th>
                <th className="p-4">Duration</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                    No attendance records found for this company yet. Click "Clock In" to create the first log!
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const emp = log.profiles || log.User || {};
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4 font-bold text-slate-900 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {emp.avatar_url ? (
                            <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            emp.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                          )}
                        </div>
                        <span>{emp.name || 'Employee'}</span>
                      </td>
                      <td className="p-4 text-slate-600 font-medium">{log.date}</td>
                      <td className="p-4 font-mono font-bold text-emerald-600">
                        {log.clockIn ? new Date(log.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </td>
                      <td className="p-4 font-mono font-bold text-red-600">
                        {log.clockOut ? new Date(log.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </td>
                      <td className="p-4 font-extrabold font-mono text-slate-900">
                        {log.durationMinutes ? `${log.durationMinutes} mins` : '—'}
                      </td>
                      <td className="p-4">
                        <span className={`ws-badge ${log.clockOut ? 'ws-badge-gray' : 'ws-badge-neon'}`}>
                          {log.clockOut ? 'COMPLETED' : 'PRESENT'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Card View */}
        <div className="block md:hidden divide-y divide-slate-100 p-3 space-y-3">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-slate-400 font-medium text-xs">
              No attendance records found yet.
            </div>
          ) : (
            logs.map((log) => {
              const emp = log.profiles || log.User || {};
              return (
                <div key={log.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-slate-900 text-white font-bold text-[10px] flex items-center justify-center overflow-hidden shrink-0">
                        {emp.avatar_url ? (
                          <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          emp.name?.charAt(0)?.toUpperCase() || 'E'
                        )}
                      </div>
                      <span className="font-extrabold text-slate-900 text-xs">{emp.name || 'Employee'}</span>
                    </div>
                    <span className={`ws-badge text-[9px] ${log.clockOut ? 'ws-badge-gray' : 'ws-badge-neon'}`}>
                      {log.clockOut ? 'COMPLETED' : 'PRESENT'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-1 text-[11px] font-mono border-t border-slate-200/40">
                    <div>
                      <span className="text-[9px] text-slate-400 uppercase font-sans font-bold block">Date</span>
                      <span className="text-slate-700 font-medium">{log.date}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 uppercase font-sans font-bold block">In / Out</span>
                      <span className="text-emerald-600 font-bold">
                        {log.clockIn ? new Date(log.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 uppercase font-sans font-bold block">Duration</span>
                      <span className="text-slate-900 font-bold">{log.durationMinutes ? `${log.durationMinutes}m` : '—'}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
