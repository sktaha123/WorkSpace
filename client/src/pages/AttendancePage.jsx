import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Clock } from 'lucide-react';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function AttendancePage() {
  const { activeCompany } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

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
    fetchAttendance();
  }, [fetchAttendance]);

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-[#3f6212]" />
            <span>Attendance Logs & Reports</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Track daily clock in/out timestamps and duration logs for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>
      </div>

      {/* Logs Table Card */}
      <div className="ws-card overflow-hidden">
        <div className="overflow-x-auto">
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
                    No attendance records found for this company yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const emp = log.profiles || log.User || {};
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4 font-bold text-slate-900 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                          {emp.name?.charAt(0)?.toUpperCase() || 'E'}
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
                        <span className="ws-badge ws-badge-neon">
                          {log.status || 'PRESENT'}
                        </span>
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
