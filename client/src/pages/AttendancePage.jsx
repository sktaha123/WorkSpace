import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { CheckCircle2, Clock, User, Download, Calendar, Search, Users, ChevronDown, ChevronUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function AttendancePage() {
  const { activeCompany, user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);

  // Date filter for historical records
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [searchEmployee, setSearchEmployee] = useState('');
  const [showTableView, setShowTableView] = useState(false);

  // Bulletproof local date string YYYY-MM-DD
  const d = new Date();
  const localToday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const utcToday = new Date().toISOString().split('T')[0];

  const fetchAttendance = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/attendance`);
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

  // Today's present logs
  const todayLogs = logs.filter(l => l.date === localToday || l.date === utcToday);
  const myTodayLog = todayLogs.find(l => l.user_id === user?.id);
  const isMarkedPresent = Boolean(myTodayLog);

  // Filter logs for selected historical date & employee search
  const selectedDateLogs = logs.filter(l => {
    const matchesDate = !selectedDate || l.date === selectedDate;
    const empName = l.profiles?.name?.toLowerCase() || '';
    const empUsername = l.profiles?.username?.toLowerCase() || '';
    const q = searchEmployee.trim().toLowerCase();
    const matchesSearch = !q || empName.includes(q) || empUsername.includes(q);
    return matchesDate && matchesSearch;
  });

  const handleMarkPresent = async () => {
    if (isMarkedPresent) {
      toast('You are already marked present today.', { icon: '✅' });
      return;
    }
    setMarking(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/mark-present`);
      if (res.data.success) {
        toast.success('Marked as present');
        fetchAttendance();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark presence.');
    } finally {
      setMarking(false);
    }
  };

  const handleExportCSV = () => {
    if (logs.length === 0) { toast.error('No attendance data to export.'); return; }
    const headers = ['Employee Name', 'Username', 'Date', 'Status'];
    const rows = logs.map(log => {
      const name = log.profiles?.name || 'Unknown';
      const username = log.profiles?.username || '';
      return [name, username, log.date || '', 'PRESENT'];
    });
    const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${activeCompany?.name || 'WorkSphere'}_Attendance.csv`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Exported');
  };

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">

      {/* Page Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-fg tracking-tight flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-accent-text shrink-0" />
            Attendance
          </h1>
          <p className="text-xs sm:text-sm text-fg-3 font-medium mt-1">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            {' · '}<span className="font-bold text-fg-2">{activeCompany?.name}</span>
          </p>
        </div>
        <button
          onClick={handleExportCSV}
          className="px-3.5 py-2 rounded-full bg-surface border border-line hover:bg-surface-2 text-fg-2 font-extrabold text-xs flex items-center gap-1.5 shadow-xs transition shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-accent-text" />
          <span className="hidden sm:inline">Export CSV</span>
        </button>
      </div>

      {/* ── Mark Present Action Card ── */}
      <div className="ws-card p-8 flex flex-col items-center text-center gap-5">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all ${
          isMarkedPresent
            ? 'bg-accent'
            : 'bg-surface-2'
        }`}>
          <CheckCircle2 className={`w-10 h-10 ${isMarkedPresent ? 'text-fg' : 'text-fg-3'}`} />
        </div>

        <div>
          <p className="text-lg font-extrabold text-fg">
            {isMarkedPresent ? "You're marked present today" : 'Mark your attendance for today'}
          </p>
          <p className="text-xs text-fg-3 font-medium mt-1">
            {isMarkedPresent
              ? 'Attendance submitted for today'
              : 'Click the button below to confirm your presence'}
          </p>
        </div>

        <button
          onClick={handleMarkPresent}
          disabled={marking || isMarkedPresent}
          className={`px-10 py-3.5 rounded-full font-extrabold text-sm shadow-md transition-all disabled:opacity-60 ${
            isMarkedPresent
              ? 'bg-surface-2 text-fg-3 cursor-default'
              : 'bg-inverse text-white hover:bg-inverse'
          }`}
        >
          {marking ? 'Marking...' : isMarkedPresent ? '✓ Present' : 'Present'}
        </button>
      </div>

      {/* ── Section 1: Present Today ── */}
      <div className="ws-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-fg flex items-center gap-2">
              <span>Present Today</span>
              <span className="ws-badge ws-badge-neon text-[10px] px-2 py-0.5">
                {todayLogs.length} Present
              </span>
            </h2>
            <p className="text-xs text-fg-3 font-medium mt-0.5">
              Live list of present members for {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-fg-3 bg-surface-2 px-3 py-1 rounded-full">
            {localToday}
          </span>
        </div>

        {todayLogs.length === 0 ? (
          <div className="py-8 text-center bg-surface-2/50 rounded-2xl border border-dashed border-line">
            <p className="text-fg-3 text-xs font-medium">No one has marked attendance yet today.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {todayLogs.map(log => {
              const emp = log.profiles || {};
              const isCurrentUser = log.user_id === user?.id;

              return (
                <div
                  key={log.id}
                  className={`p-3.5 rounded-2xl border flex flex-col items-center text-center gap-2 transition ${
                    isCurrentUser
                      ? 'bg-accent/10 border-accent/60 shadow-xs'
                      : 'bg-surface-2/80 border-line hover:bg-surface-2/80'
                  }`}
                >
                  <div className="relative">
                    <div className="w-12 h-12 rounded-full bg-inverse text-inverse-fg font-bold text-sm flex items-center justify-center overflow-hidden ring-2 ring-accent">
                      {emp.avatar_url ? (
                        <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        emp.name?.charAt(0)?.toUpperCase() || <User className="w-5 h-5" />
                      )}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-accent border-2 border-surface" title="Present" />
                  </div>

                  <div className="min-w-0 w-full">
                    <p className="text-xs font-extrabold text-fg truncate">
                      {emp.name || emp.username || 'Member'}
                    </p>
                    <span className="ws-badge ws-badge-neon text-[9px] mt-1 inline-block">
                      Present
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Section 2: Attendance Record History ── */}
      <div className="ws-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-extrabold text-fg flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent-text" />
              <span>Attendance Record History</span>
            </h2>
            <p className="text-xs text-fg-3 font-medium mt-0.5">
              Select any past date to view who was present.
            </p>
          </div>

          <button
            onClick={() => setShowTableView(v => !v)}
            className="text-xs font-extrabold text-fg-2 bg-surface-2 hover:bg-surface-3 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5"
          >
            {showTableView ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{showTableView ? 'Card View' : 'Table View'}</span>
          </button>
        </div>

        {/* Filter Controls Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Date Picker */}
          <div className="relative">
            <label className="text-[10px] font-extrabold text-fg-3 uppercase tracking-wider block mb-1">
              Select Date
            </label>
            <input
              type="date"
              aria-label="Date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="ws-input text-xs font-bold font-mono"
            />
          </div>

          {/* Employee Search */}
          <div>
            <label className="text-[10px] font-extrabold text-fg-3 uppercase tracking-wider block mb-1">
              Search Employee
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchEmployee}
                onChange={e => setSearchEmployee(e.target.value)}
                placeholder="Filter by name..."
                aria-label="Filter by name"
                className="ws-input pl-9 text-xs"
              />
            </div>
          </div>

          {/* Quick Presets */}
          <div className="sm:col-span-2 lg:col-span-1 flex items-end gap-2">
            <button
              onClick={() => setSelectedDate(localToday)}
              className={`flex-1 py-2 text-xs font-bold rounded-xl border transition ${
                selectedDate === localToday
                  ? 'bg-inverse text-white border-fg'
                  : 'bg-surface-2 text-fg-2 border-line hover:bg-surface-2'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => {
                const y = new Date();
                y.setDate(y.getDate() - 1);
                const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
                setSelectedDate(yStr);
              }}
              className="flex-1 py-2 text-xs font-bold rounded-xl bg-surface-2 text-fg-2 border border-line hover:bg-surface-2 transition"
            >
              Yesterday
            </button>
            <button
              onClick={() => { setSelectedDate(''); setSearchEmployee(''); }}
              className="flex-1 py-2 text-xs font-bold rounded-xl bg-surface-2 text-fg-2 border border-line hover:bg-surface-2 transition"
            >
              All Time
            </button>
          </div>
        </div>

        {/* Summary Badge */}
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-2 border border-line text-xs">
          <div className="flex items-center gap-2 font-extrabold text-fg-2">
            <Users className="w-4 h-4 text-fg-3" />
            <span>{selectedDateLogs.length} Present Member{selectedDateLogs.length !== 1 ? 's' : ''}</span>
            {selectedDate && <span className="font-mono text-fg-3 font-normal">({selectedDate})</span>}
          </div>
          <span className="ws-badge ws-badge-neon text-[10px]">
            {selectedDateLogs.length} Present
          </span>
        </div>

        {/* View mode 1: Card View (Default) */}
        {!showTableView && (
          selectedDateLogs.length === 0 ? (
            <div className="py-12 text-center bg-surface-2/50 rounded-2xl border border-dashed border-line">
              <p className="text-fg-3 text-xs font-medium">No attendance records found for the selected filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {selectedDateLogs.map(log => {
                const emp = log.profiles || {};

                return (
                  <div key={log.id} className="p-4 rounded-2xl bg-surface border border-line shadow-2xs flex items-center gap-3 hover:border-line-strong transition">
                    <div className="w-10 h-10 rounded-full bg-inverse text-inverse-fg font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                      {emp.avatar_url ? (
                        <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        emp.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-fg truncate">{emp.name || 'Member'}</p>
                      <p className="text-[10px] font-mono text-fg-3 truncate">{log.date}</p>
                    </div>
                    <span className="ws-badge ws-badge-neon text-[9px] shrink-0">
                      Present
                    </span>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* View mode 2: Table View */}
        {showTableView && (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="text-xs font-bold uppercase tracking-wider bg-surface-2 text-fg-3 border-b border-line">
                <tr>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {selectedDateLogs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-fg-3 font-medium text-xs">No records found.</td>
                  </tr>
                ) : (
                  selectedDateLogs.map(log => {
                    const emp = log.profiles || {};
                    return (
                      <tr key={log.id} className="hover:bg-surface-2/80 transition-colors">
                        <td className="p-3.5 font-bold text-fg flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-inverse text-inverse-fg font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                            {emp.avatar_url ? (
                              <img src={emp.avatar_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              emp.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                            )}
                          </div>
                          <span className="text-xs">{emp.name || 'Employee'}</span>
                        </td>
                        <td className="p-3.5 text-fg-2 font-mono text-xs">{log.date}</td>
                        <td className="p-3.5">
                          <span className="ws-badge ws-badge-neon text-[10px]">
                            Present
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
