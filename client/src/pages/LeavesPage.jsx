import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import useAsked from '../hooks/useAsked';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus, Check, X, SlidersHorizontal } from 'lucide-react';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { RouteSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import { MyDaysLeft, TeamDaysLeft } from '../components/leave/DaysLeft';
import { LeaveRules, PersonDays } from '../components/leave/LeaveSettings';
import Boxes from '../components/ui/Boxes';
import LeavePreview from '../components/leave/LeavePreview';
import Holidays from '../components/leave/Holidays';
import { LEAVE_TYPES, dayCount, leaveName } from '../utils/leave';

const STATUS_CONFIG = {
  APPROVED: { cls: 'ws-badge ws-badge-green', label: 'Approved' },
  REJECTED: { cls: 'ws-badge ws-badge-red', label: 'Rejected' },
  PENDING: { cls: 'ws-badge ws-badge-amber', label: 'Waiting' },
};

// Dates arrive as YYYY-MM-DD; building them by parts avoids a time zone moving them a day.
const shortDate = (value) => {
  if (!value) return '';
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: y === new Date().getFullYear() ? undefined : 'numeric' });
};

const FIRST = 10; // earlier requests shown at first
const EMPTY_LEAVE = { leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' };

export default function LeavesPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const { isOwner, canApproveLeave, may, mayAll } = usePermissions();
  const seesOthers = canApproveLeave || may('ATTENDANCE_SEE');
  const setsDays = mayAll('LEAVE_RULES');
  const setsHolidays = mayAll('HOLIDAYS');
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;

  const [leaves, setLeaves] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewingAs, setReviewingAs] = useState(null);
  const [newLeave, setNewLeave] = useState(EMPTY_LEAVE);
  const [allEarlier, setAllEarlier] = useState(false);
  const [balances, setBalances] = useState(null); // null when they did not load: requests still work
  const [holidays, setHolidays] = useState(null); // null when they did not load
  const [showRules, setShowRules] = useState(false);
  const [person, setPerson] = useState(null); // whose numbers are being changed

  const load = useCallback(async () => {
    const [res, left, closed] = await Promise.all([
      API.get(`/companies/${companyId}/attendance/leaves`),
      API.get(`/companies/${companyId}/attendance/leave-balances`).catch((err) => { console.error('Could not load the days left:', err); return null; }),
      API.get(`/companies/${companyId}/attendance/holidays`).catch((err) => { console.error('Could not load the holidays:', err); return null; }),
    ]);
    return () => { setLeaves(res.data.leaves || []); setBalances(left?.data || null); setHolidays(closed?.data.holidays || null); };
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, ['attendance']);

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    if (!newLeave.startDate || !newLeave.endDate || !newLeave.reason.trim()) {
      toast.error('Fill in the dates and the reason.');
      return;
    }
    if (newLeave.endDate < newLeave.startDate) {
      toast.error('The last day is before the first day.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/leaves`, newLeave);
      if (res.data.success) {
        toast.success('Leave request sent');
        setShowModal(false);
        setNewLeave(EMPTY_LEAVE);
        reload();
      }
    } catch (err) {
      console.error('Error submitting leave:', err);
      toast.error(err.response?.data?.message || 'Could not send the request. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewLeave = async (leaveId, status) => {
    setReviewingId(leaveId);
    setReviewingAs(status);
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/attendance/leaves/${leaveId}/review`, { status });
      if (res.data.success) {
        toast.success(`Leave ${status === 'APPROVED' ? 'approved' : 'rejected'}`);
        setLeaves(prev => prev.map(l => l.id === leaveId ? { ...l, status } : l));
        reload({ quiet: true });
      }
    } catch (err) {
      console.error('Error reviewing leave:', err);
      toast.error(err.response?.data?.message || 'Could not save your answer. Try again.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleCancelLeave = async (leaveId) => {
    if (!(await confirm({ title: 'Cancel this request?', message: 'It is removed, and no one needs to answer it.', confirmLabel: 'Cancel request', cancelLabel: 'Keep it', tone: 'danger' }))) return;
    setReviewingId(leaveId);
    try {
      await API.delete(`/companies/${companyId}/attendance/leaves/${leaveId}`);
      toast.success('Leave request cancelled');
      setLeaves((prev) => prev.filter((l) => l.id !== leaveId));
      reload({ quiet: true });
    } catch (err) {
      console.error('Error cancelling leave:', err);
      toast.error(err.response?.data?.message || 'Could not cancel the request.');
      reload();
    } finally {
      setReviewingId(null);
    }
  };

  const views = [
    { value: 'requests', label: 'Requests', count: leaves.filter((l) => l.can_decide && l.user_id !== user?.id).length },
    ...((canApproveLeave || setsDays) && balances && (setsDays || balances.rules) ? [{ value: 'days', label: 'Days left' }] : []),
    ...(holidays && (setsHolidays || holidays.length) ? [{ value: 'holidays', label: 'Holidays' }] : []),
  ];
  const [view, open] = useView(views);
  useAsked({ create: !isOwner && (() => setShowModal(true)) }, !loading);

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const todayKey = new Date().toLocaleDateString('en-CA');
  const approved = leaves.filter((l) => l.status === 'APPROVED');
  const waiting = leaves.filter((l) => l.status === 'PENDING');
  const toDecide = waiting.filter((l) => l.can_decide && l.user_id !== user?.id);
  const byStart = (a, b) => a.start_date.localeCompare(b.start_date);
  const away = approved.filter((l) => l.start_date <= todayKey && todayKey <= l.end_date).sort(byStart);
  const coming = approved.filter((l) => l.start_date > todayKey).sort(byStart);
  const groups = [
    { title: 'Waiting for you', items: toDecide, decide: true },
    { title: 'Waiting for an answer', items: waiting.filter((l) => !toDecide.includes(l)) },
    { title: seesOthers ? 'Away now' : 'On leave now', items: away },
    { title: 'Coming up', items: coming },
  ].filter((g) => g.items.length);
  const earlier = leaves.filter((l) => l.status !== 'PENDING' && !away.includes(l) && !coming.includes(l));

  const row = (l, { decide, answered } = {}) => {
    const emp = l.profiles || {};
    const config = STATUS_CONFIG[l.status] || STATUS_CONFIG.PENDING;
    const { balance } = l;
    const name = emp.name || emp.username || 'Member';

    return (
      <li key={l.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
        {l.user_id !== user?.id && <Avatar name={name} src={emp.avatar_url} size="lg" />}
        <div className={`min-w-0 flex-1 ${l.status === 'PENDING' && l.user_id === user?.id ? 'max-sm:basis-full' : ''}`}>
          {l.user_id !== user?.id && <p className="text-base font-medium text-fg">{name}</p>}
          <p className={l.user_id === user?.id ? 'text-base font-medium text-fg' : 'mt-0.5 text-sm text-fg-2'}>
            {shortDate(l.start_date)}{l.end_date !== l.start_date ? ` to ${shortDate(l.end_date)}` : ''}
            {Number.isInteger(l.days) && <span className="whitespace-nowrap text-fg-3">, {dayCount(l.days)}</span>}
          </p>
          <p className="mt-0.5 break-words text-sm text-fg-3">{leaveName(l.leave_type || 'CASUAL')} leave{l.reason && `: ${l.reason}`}</p>
          {balance && (
            <div className="mt-2.5 max-w-56"><Boxes small left={Math.max(0, balance.left)} asked={Math.min(l.days || 0, Math.max(0, balance.left))} limit={balance.limit} label="Days left, and the days asked for" /></div>)}
          {balance && (
            <p className={`mt-1.5 text-sm ${balance.over > 0 ? 'text-warn' : 'text-fg-3'}`}>
              {balance.over > 0 ? `${dayCount(balance.over)} more than the ${balance.left} left` : `${Math.max(0, balance.left - (l.days || 0))} of ${balance.limit} left after this`}
            </p>
          )}
        </div>
        {decide && (
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" onClick={() => handleReviewLeave(l.id, 'REJECTED')} disabled={reviewingId === l.id} className="ws-btn-secondary max-sm:flex-1 text-bad">
              {reviewingId === l.id && reviewingAs === 'REJECTED' ? <Spinner className="w-4" /> : <X className="h-4 w-4" />} Reject
            </button>
            <button type="button" onClick={() => handleReviewLeave(l.id, 'APPROVED')} disabled={reviewingId === l.id} className="ws-btn-primary max-sm:flex-1">
              {reviewingId === l.id && reviewingAs === 'APPROVED' ? <Spinner className="w-4" /> : <Check className="h-4 w-4" />} Approve
            </button>
          </div>
        )}
        {answered && <span className={config.cls}>{config.label}</span>}
        {l.status === 'PENDING' && l.user_id === user?.id && (
          <button type="button" onClick={() => handleCancelLeave(l.id)} disabled={reviewingId === l.id} className="ws-btn-secondary max-sm:w-full">
            {reviewingId === l.id && <Spinner className="w-4" />} Cancel request
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="w-full max-w-5xl space-y-3 px-4 py-4 [&>header]:mb-5 lg:space-y-4 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Leave"
        description={canApproveLeave ? 'Decide what is waiting, and look back at earlier requests.' : 'Ask for time off and see where your requests stand.'}
        actions={!isOwner && (
          <button type="button" onClick={() => setShowModal(true)} className="ws-btn-primary max-lg:w-full">
            <Plus className="h-4 w-4" /> Apply for leave
          </button>
        )}
      />

      <PageTabs views={views} view={view} onChange={open} />

      {view === 'requests' && (
        <>
          {!(canApproveLeave || setsDays) && balances?.me && <MyDaysLeft types={balances.me} year={balances.year} />}
          {groups.map(({ title, items, decide }) => (
            <section key={title} aria-label={title} className="ws-section">
              <h2 className="ws-h px-4 pb-1.5 pt-4 sm:px-5 lg:pt-5">{title} <span className="font-normal text-fg-3">{items.length}</span></h2>
              <ul className="divide-y divide-line">{items.map((l) => row(l, { decide }))}</ul>
            </section>
          ))}
          {earlier.length > 0 && (
            <section aria-label="Earlier" className="ws-section">
              <h2 className="ws-h px-4 pb-1.5 pt-4 sm:px-5 lg:pt-5">Earlier</h2>
              <ul className="divide-y divide-line">{earlier.slice(0, allEarlier ? undefined : FIRST).map((l) => row(l, { answered: true }))}</ul>
              {earlier.length > FIRST && !allEarlier && (
                <button type="button" onClick={() => setAllEarlier(true)} className="min-h-11 w-full text-left text-sm font-medium text-fg-2 hover:text-fg">Show {earlier.length - FIRST} more</button>
              )}
            </section>
          )}
          {!leaves.length && (
            <EmptyState
              scene="leave" title={seesOthers ? 'No leave requests' : 'No requests yet'}
              description={canApproveLeave ? 'When someone asks for time off, you answer it here.' : seesOthers ? 'Time off that people ask for shows here.' : 'Ask for time off, and see the answer here.'}
            />
          )}
        </>
      )}

      {view === 'days' && (
        <>
          {balances.rules && setsDays && (
            <button type="button" onClick={() => setShowRules(true)} className="ws-btn-secondary"><SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Leave rules</button>
          )}
          {balances.me && <MyDaysLeft types={balances.me} year={balances.year} />}
          {balances.rules ? <TeamDaysLeft people={balances.people} onEdit={setsDays ? setPerson : undefined} /> : setsDays && (
            <EmptyState
              scene="rest" title="No leave rules yet" description="Say how many days people get in a year. Then you see here how many each person has left."
              action={<button type="button" onClick={() => setShowRules(true)} className="ws-btn-primary">Set leave rules</button>}
            />
          )}
        </>
      )}

      {view === 'holidays' && <Holidays companyId={companyId} holidays={holidays} today={todayKey} canChange={setsHolidays} onChanged={() => reload({ quiet: true })} />}

      {/* Apply Leave Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setNewLeave(EMPTY_LEAVE); }}
        title="Apply for leave"
        footer={
          <>
            <button type="button" onClick={() => { setShowModal(false); setNewLeave(EMPTY_LEAVE); }} className="ws-btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="submit"
              form="leave-form"
              disabled={submitting}
              className="ws-btn-primary text-xs disabled:opacity-50"
            >
              {submitting ? (
                <Spinner className="w-4" />
              ) : 'Send request'}
            </button>
          </>
        }
      >
        <form id="leave-form" onSubmit={handleApplyLeave} className="space-y-4">
          <div className="space-y-1">
            <label className="mb-1.5 block text-xs font-medium text-fg-2">Type</label>
            <select
              value={newLeave.leaveType}
              onChange={e => setNewLeave({ ...newLeave, leaveType: e.target.value })}
              className="ws-input w-full"
            >
              {LEAVE_TYPES.map(({ id, name }) => <option key={id} value={id}>{name} leave</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="mb-1.5 block text-xs font-medium text-fg-2">First day</label>
              <input
                type="date" required
                value={newLeave.startDate}
                min={todayKey}
                onChange={e => setNewLeave({ ...newLeave, startDate: e.target.value })}
                className="ws-input w-full"
              />
            </div>
            <div className="space-y-1">
              <label className="mb-1.5 block text-xs font-medium text-fg-2">Last day</label>
              <input
                type="date" required
                value={newLeave.endDate}
                min={newLeave.startDate || todayKey}
                onChange={e => setNewLeave({ ...newLeave, endDate: e.target.value })}
                className="ws-input w-full"
              />
            </div>
          </div>

          <LeavePreview companyId={companyId} leaveType={newLeave.leaveType} startDate={newLeave.startDate} endDate={newLeave.endDate} />

          <div className="space-y-1">
            <label className="mb-1.5 block text-xs font-medium text-fg-2">Reason</label>
            <textarea
              rows={3} required
              value={newLeave.reason}
              onChange={e => setNewLeave({ ...newLeave, reason: e.target.value })}
              className="ws-input w-full resize-none"
              placeholder="Why you need the time off"
            />
          </div>
        </form>
      </Modal>

      {showRules && <LeaveRules companyId={companyId} onClose={() => setShowRules(false)} onSaved={() => reload({ quiet: true })} />}
      {person && <PersonDays companyId={companyId} person={person} rules={balances.rules} onClose={() => setPerson(null)} onSaved={() => reload({ quiet: true })} />}
    </div>
  );
}
