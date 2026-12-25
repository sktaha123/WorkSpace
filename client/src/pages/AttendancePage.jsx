import Overview from '../components/phone/Overview';
import PhoneAttendance from '../components/phone/PhoneAttendance';
import { useIsPhone } from '../hooks/useIsPhone';
import Avatar from '../components/ui/Avatar';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import API from '../services/api';
import { CheckCircle2, Download, Search, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { RouteSkeleton } from '../components/SkeletonLoader';
import { usePermissions } from '../hooks/usePermissions';
import { Spinner } from '../components/Brand';
import useMyTeam from '../hooks/useMyTeam';
import { holidayOn } from '../utils/holidays';

const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
// A closed day: a line through the middle, so it does not read as a missing one.
const CLOSED = 'bg-[linear-gradient(var(--ws-line-strong),var(--ws-line-strong))] bg-[length:100%_2px] bg-center bg-no-repeat';

export default function AttendancePage() {
  const { activeCompany, user } = useAuth();
  const companyId = activeCompany?.id;
  const { canViewAllAttendance, leadsDepartment, isOwner, isSuperAdmin } = usePermissions();
  const team = useMyTeam();
  // A department manager sees the sheet too, for their own people only.
  const seesOthers = canViewAllAttendance || leadsDepartment;
  const [logs, setLogs] = useState([]);
  const [marking, setMarking] = useState(false);
  const [correcting, setCorrecting] = useState(null); // the person whose missed day is being saved
  const [missedId, setMissedId] = useState('');

  const [members, setMembers] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const sheetRef = useRef(null);
  const isPhone = useIsPhone();
  const [searchEmployee, setSearchEmployee] = useState('');

  // Bulletproof local date string YYYY-MM-DD
  const d = new Date();
  const localToday = dateKey(d);
  const utcToday = new Date().toISOString().split('T')[0];

  // The sheet shows one month; the panel above it shows one day of that month.
  const [month, setMonth] = useState(() => ({ y: d.getFullYear(), m: d.getMonth() }));
  const [selectedDate, setSelectedDate] = useState(localToday);

  const load = useCallback(async () => {
    // Without dates the server returns only the newest records, so the month on screen is asked for as well.
    const last = new Date(month.y, month.m + 1, 0);
    const [recent, shown, closed] = await Promise.all([
      API.get(`/companies/${companyId}/attendance`),
      API.get(`/companies/${companyId}/attendance`, { params: { dateFrom: dateKey(new Date(month.y, month.m, 1)), dateTo: dateKey(last) } }),
      API.get(`/companies/${companyId}/attendance/holidays`).catch((err) => { console.error('Could not load the holidays:', err); return null; }),
    ]);
    const all = new Map([...(recent.data.attendances || []), ...(shown.data.attendances || [])].map((log) => [log.id, log]));
    return () => { setLogs([...all.values()]); setHolidays(closed?.data.holidays || []); };
  }, [companyId, month]);
  const { loading, failed, refreshing, reload } = useLoad(load, ['attendance']);

  // Everyone gets a row, including people with nothing recorded yet.
  useEffect(() => {
    if (!activeCompany || !seesOthers) return;
    API.get(`/companies/${activeCompany.id}`)
      .then((res) => setMembers(res.data.company?.company_members || []))
      .catch((err) => console.error('Error loading members:', err));
  }, [activeCompany, seesOthers]);

  // Today's present logs
  const todayLogs = logs.filter(l => l.date === localToday || l.date === utcToday);
  const myTodayLog = todayLogs.find(l => l.user_id === user?.id);
  const isMarkedPresent = Boolean(myTodayLog);

  // On narrow screens the sheet scrolls sideways: open it with today in view.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || loading) return;
    const cell = sheet.querySelector('[data-today]');
    sheet.scrollLeft = cell ? cell.offsetLeft - sheet.clientWidth + cell.offsetWidth * 2 : 0;
  }, [loading, month, isPhone]);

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
        reload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark presence.');
    } finally {
      setMarking(false);
    }
  };

  const addMissedDay = async (userId, date) => {
    setCorrecting(userId);
    try {
      await API.post(`/companies/${companyId}/attendance/missed-days`, { userId, date });
      toast.success('Marked present');
      setMissedId('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not mark that day.');
    }
    await reload();
    setCorrecting(null);
  };

  const removeMissedDay = async (log) => {
    setCorrecting(log.user_id);
    try {
      await API.delete(`/companies/${companyId}/attendance/missed-days/${log.id}`);
      toast.success('Mark removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove that day.');
    }
    await reload();
    setCorrecting(null);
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
    link.href = url; link.download = `${activeCompany?.name || 'Goalstrand'}_Attendance.csv`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Exported');
  };

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const days = Array.from({ length: new Date(month.y, month.m + 1, 0).getDate() }, (_, i) => new Date(month.y, month.m, i + 1));
  const present = new Set(logs.map((log) => `${log.user_id}|${log.date}`));
  const people = new Map();
  if (user && !canViewAllAttendance) people.set(user.id, user);
  members
    .filter((m) => canViewAllAttendance || team.has(m.user_id))
    .forEach((m) => people.set(m.user_id, m.profiles || {}));
  logs.forEach((log) => { if (!people.has(log.user_id)) people.set(log.user_id, log.profiles || {}); });
  const nameOf = (p) => p?.name || p?.username || 'Member';
  const q = searchEmployee.trim().toLowerCase();
  const rows = [...people.entries()]
    .filter(([, p]) => !q || nameOf(p).toLowerCase().includes(q) || p?.username?.toLowerCase().includes(q))
    .sort(([, a], [, b]) => nameOf(a).localeCompare(nameOf(b)));

  const closedFor = (key) => holidayOn(holidays, key);
  const closedToday = closedFor(localToday);
  const myToday = isMarkedPresent ? 'You are marked present' : closedToday ? `Closed today: ${closedToday}` : 'You have not marked today yet';
  const dayLogs = selectedDate === localToday ? todayLogs : logs.filter((log) => log.date === selectedDate);
  const longDate = (key) => {
    const [y, m, day] = key.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const isThisMonth = month.y === d.getFullYear() && month.m === d.getMonth();
  const shiftMonth = (step) => {
    const next = new Date(month.y, month.m + step, 1);
    setMonth({ y: next.getFullYear(), m: next.getMonth() });
    setMissedId('');
    setSelectedDate(next.getFullYear() === d.getFullYear() && next.getMonth() === d.getMonth() ? localToday : dateKey(next));
  };

  // A record can carry the UTC date; today must read the same as in the count of who is in today.
  const phonePresent = new Set([...present, ...todayLogs.map((log) => `${log.user_id}|${localToday}`)]);

  // The Owner can mark other people for today and the 7 days before it (the server applies the same rule, in UTC
  // days). For today the Owner uses their own button. A day added by hand has no clock-in time.
  const firstOpenDay = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];
  const openDay = (isOwner || isSuperAdmin) && selectedDate >= firstOpenDay && selectedDate <= localToday;
  const recordDate = selectedDate === localToday ? utcToday : selectedDate;
  const active = new Set(members.filter((m) => !m.status || m.status === 'ACTIVE').map((m) => m.user_id));
  const canCorrect = (id) => openDay && !(id === user?.id && selectedDate === localToday);
  const addedLog = (id) => dayLogs.find((log) => log.user_id === id && !log.clock_in);
  const canAdd = (id) => canCorrect(id) && active.has(id) && !phonePresent.has(`${id}|${selectedDate}`);
  const missed = [...people.entries()].filter(([id]) => canAdd(id)).sort(([, a], [, b]) => nameOf(a).localeCompare(nameOf(b)));
  const busy = Boolean(correcting) || refreshing;

  const search = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
      <input type="search" value={searchEmployee} onChange={(e) => setSearchEmployee(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="ws-input w-full !pl-9" />
    </div>
  );
  const inToday = [...people.keys()].filter((id) => todayLogs.some((log) => log.user_id === id)).length;

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Attendance"
        description={seesOthers ? 'Mark yourself present, and see who was in on any day.' : 'Mark yourself present, and look back at your own days.'}
        actions={(
          <>
            <button type="button" onClick={handleExportCSV} className="ws-btn-secondary">
              <Download className="h-4 w-4" /> Export CSV
            </button>
            {!isMarkedPresent && (
              <button type="button" onClick={handleMarkPresent} disabled={marking} className={closedToday ? 'ws-btn-secondary' : 'ws-btn-primary'}>
                {marking ? <Spinner className="w-4" /> : <CheckCircle2 className="h-4 w-4" />} {marking ? 'Saving…' : closedToday ? 'I am working' : 'Mark present'}
              </button>
            )}
          </>
        )}
      />

      <Overview
        headline={seesOthers ? `${inToday} of ${people.size} present today` : isMarkedPresent ? 'You are marked present today' : myToday}
        note={seesOthers ? `${myToday}.` : null}
      />

      {isPhone ? (
        <PhoneAttendance
          month={month} days={days} rows={rows} present={phonePresent} today={localToday} selected={selectedDate} isThisMonth={isThisMonth}
          seesOthers={seesOthers} userId={user?.id} dateKey={dateKey} longDate={longDate} nameOf={nameOf}
          closedFor={closedFor} onSelect={setSelectedDate} onShift={shiftMonth} search={search}
          canAdd={canAdd} canCorrect={canCorrect} addedLog={addedLog} correcting={correcting} busy={busy}
          onAdd={(id) => addMissedDay(id, recordDate)} onRemove={removeMissedDay}
        />
      ) : (
      <>
      {seesOthers && (
      <section className="ws-section p-4 sm:p-5" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">
            {selectedDate === localToday ? 'Present today' : `Present on ${longDate(selectedDate)}`}{' '}
            <span className="font-normal text-fg-3">{dayLogs.length}</span>
          </h2>
          {selectedDate === localToday && (
            <p className={`text-xs ${isMarkedPresent ? 'text-ok' : 'text-fg-3'}`}>
              {myToday}
            </p>
          )}
        </div>
        {dayLogs.length === 0 ? (
          <p className="mt-2 text-sm text-fg-3">No one marked attendance{selectedDate === localToday ? ' yet today' : ' that day'}.{selectedDate !== localToday && closedFor(selectedDate) && ` The company was closed for ${closedFor(selectedDate)}.`}</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {dayLogs.map((log) => {
              const emp = log.profiles || {};
              return (
                <li key={log.id || log.user_id} className={`flex items-center gap-2 rounded-lg border py-1.5 pl-1.5 pr-3 ${log.user_id === user?.id ? 'border-accent' : 'border-line'}`}>
                  <Avatar name={nameOf(emp)} src={emp.avatar_url} size="sm" />
                  <span className="text-sm text-fg">{nameOf(emp)}</span>
                  {!log.clock_in && <span className="text-xs text-fg-3">Added by hand</span>}
                  {!log.clock_in && canCorrect(log.user_id) && (
                    <button type="button" onClick={() => removeMissedDay(log)} disabled={busy} className="-mr-1.5 rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-bad disabled:opacity-45" aria-label={`Remove the mark for ${nameOf(emp)}`}>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {missed.length > 0 && (
          <form onSubmit={(e) => { e.preventDefault(); addMissedDay(missedId, recordDate); }} className="mt-4 flex flex-wrap items-end gap-2">
            <label className="w-64">
              <span className="mb-1.5 block text-xs font-medium text-fg-2">Mark someone present</span>
              <select value={missedId} onChange={(e) => setMissedId(e.target.value)} className="ws-input w-full" required>
                <option value="">Choose someone</option>
                {missed.map(([id, person]) => <option key={id} value={id}>{nameOf(person)}</option>)}
              </select>
            </label>
            <button type="submit" disabled={busy || !missedId} className="ws-btn-secondary">
              {correcting ? <Spinner className="w-4" /> : <Plus className="h-4 w-4" />} Mark present
            </button>
          </form>
        )}
      </section>
      )}

      <section className="ws-section overflow-hidden" aria-label="Month sheet">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:px-4">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => shiftMonth(-1)} className="rounded-lg p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="w-36 text-center text-sm font-semibold text-fg">
              {new Date(month.y, month.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </h2>
            <button type="button" onClick={() => shiftMonth(1)} disabled={isThisMonth} className="rounded-lg p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg disabled:opacity-30" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {seesOthers && (
            <div className="w-full sm:w-56">{search}</div>
          )}
        </div>

        <div ref={sheetRef} className="overflow-x-auto" data-lenis-prevent>
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-2xs text-fg-3">
                <th scope="col" className="sticky left-0 z-10 min-w-[150px] bg-surface px-4 py-2 font-medium">Person</th>
                {days.map((day) => {
                  const key = dateKey(day);
                  return (
                    <th key={key} scope="col" data-today={key === localToday ? '' : undefined} className="px-0.5 py-1 text-center font-normal">
                      <button
                        type="button"
                        onClick={() => { setSelectedDate(key); setMissedId(''); }}
                        disabled={key > localToday}
                        aria-pressed={key === selectedDate}
                        aria-label={`${longDate(key)}${closedFor(key) ? `, closed for ${closedFor(key)}` : ''}`}
                        title={closedFor(key)}
                        className={`flex w-6 flex-col items-center rounded-md py-1 transition-colors disabled:opacity-40 ${key === selectedDate ? 'bg-surface-3 text-fg' : 'hover:bg-surface-2'}`}
                      >
                        <span aria-hidden="true">{day.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                        <span className={`font-mono ${key === localToday ? 'font-semibold text-accent-text' : ''}`}>{day.getDate()}</span>
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="px-4 py-2 text-right font-medium">Days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([id, person]) => {
                const total = days.filter((day) => present.has(`${id}|${dateKey(day)}`)).length;
                return (
                  <tr key={id} className="border-t border-line">
                    <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2 font-normal">
                      <span className="flex items-center gap-2">
                        <Avatar name={nameOf(person)} src={person.avatar_url} size="sm" />
                        <span className="max-w-[120px] truncate text-sm text-fg">{nameOf(person)}</span>
                      </span>
                    </th>
                    {days.map((day) => {
                      const key = dateKey(day);
                      const here = present.has(`${id}|${key}`);
                      const holiday = !here && closedFor(key);
                      return (
                        <td key={key} className="relative px-0.5 py-2 text-center">
                          {key === localToday && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-accent-text" />}
                          <span
                            className={`mx-auto block h-4 w-4 rounded-[3px] ${here ? 'bg-ok' : holiday ? CLOSED : key > localToday ? 'border border-dashed border-line' : 'bg-surface-3'}`}
                            title={`${nameOf(person)}, ${longDate(key)}: ${here ? 'present' : holiday ? `closed for ${holiday}` : key > localToday ? 'not yet' : 'not marked'}`}
                          >
                            <span className="sr-only">{here ? 'Present' : holiday ? 'Closed' : 'Not marked'}</span>
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-4 py-2 text-right text-sm font-mono text-fg-2">{total}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={days.length + 2} className="px-4 py-8 text-center text-sm text-fg-3">No one matches that name.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="flex flex-wrap items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-fg-3">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-ok" /> Present</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-surface-3" /> Not marked</span>
          {days.some((day) => closedFor(dateKey(day))) && <span className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-[3px] ${CLOSED}`} /> Closed</span>}
          {seesOthers && <span>Choose a date to see who was in.</span>}
        </p>
      </section>
      </>
      )}
    </div>
  );
}
