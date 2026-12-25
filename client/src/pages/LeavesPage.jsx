import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus, Check, X, SlidersHorizontal } from 'lucide-react';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { RouteSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import { MyDaysLeft, TeamDaysLeft } from '../components/leave/DaysLeft';
import { LeaveRules, PersonDays } from '../components/leave/LeaveSettings';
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
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const EMPTY_LEAVE = { leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' };

export default function LeavesPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const { isOwner, canApproveLeave } = usePermissions();
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;

  const [leaves, setLeaves] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewingAs, setReviewingAs] = useState(null);
  const [newLeave, setNewLeave] = useState(EMPTY_LEAVE);
  const [filter, setFilter] = useState('ALL');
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
      toast.error('Please fill in all required fields.');
      return;
    }
    if (newLeave.endDate < newLeave.startDate) {
      toast.error('End date cannot be before start date.');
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
      toast.error(err.response?.data?.message || 'Failed to submit leave.');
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
        toast.success(`Leave ${status === 'APPROVED' ? 'approved' : 'rejected'}.`);
        setLeaves(prev => prev.map(l => l.id === leaveId ? { ...l, status } : l));
        reload({ quiet: true });
      }
    } catch (err) {
      console.error('Error reviewing leave:', err);
      toast.error('Review failed. Please try again.');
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

  const displayedLeaves = isOwner
    ? leaves
    : leaves.filter(l => canApproveLeave || l.user_id === user?.id);

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const waiting = canApproveLeave ? displayedLeaves.filter((l) => l.status === 'PENDING' && l.user_id !== user?.id) : [];
  const record = displayedLeaves.filter((l) => !waiting.includes(l));
  const shown = record.filter((l) => filter === 'ALL' || l.status === filter);
  const count = (status) => record.filter((l) => l.status === status).length;

  const todayKey = new Date().toLocaleDateString('en-CA');
  const awayToday = new Set(displayedLeaves
    .filter((l) => l.status === 'APPROVED' && (l.start_date || l.startDate) <= todayKey && todayKey <= (l.end_date || l.endDate))
    .map((l) => l.user_id)).size;

  const row = (l, decide) => {
    const emp = l.profiles || {};
    const config = STATUS_CONFIG[l.status] || STATUS_CONFIG.PENDING;
    const type = l.leave_type || l.leaveType || 'CASUAL';
    const start = l.start_date || l.startDate || '';
    const end = l.end_date || l.endDate || '';
    const { balance } = l;
    const name = emp.name || emp.username || 'Member';

    return (
      <li key={l.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
        <Avatar name={name} src={emp.avatar_url} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-fg">
            <span className="font-medium">{name}</span>
            {l.user_id === user?.id && <span className="text-fg-3"> (you)</span>}
            <span className="text-fg-3"> · {leaveName(type)} leave</span>
          </p>
          <p className="mt-0.5 text-sm text-fg-2">
            {shortDate(start)}{end && end !== start ? ` to ${shortDate(end)}` : ''}
            {Number.isInteger(l.days) && <span className="text-fg-3"> · {dayCount(l.days)}</span>}
          </p>
          {balance && (
            <p className={`mt-0.5 text-sm ${balance.over > 0 ? 'text-warn' : 'text-fg-3'}`}>
              {balance.over > 0 ? `${dayCount(balance.over)} more than the ${balance.left} left` : `${balance.left} of ${balance.limit} left before this`}
            </p>
          )}
          {l.reason && <p className="mt-1 break-words text-sm text-fg-3">{l.reason}</p>}
        </div>
        {decide ? (
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            <button type="button" onClick={() => handleReviewLeave(l.id, 'REJECTED')} disabled={reviewingId === l.id} className="ws-btn-secondary text-bad">
              {reviewingId === l.id && reviewingAs === 'REJECTED' ? <Spinner className="w-4" /> : <X className="h-4 w-4" />} Reject
            </button>
            <button type="button" onClick={() => handleReviewLeave(l.id, 'APPROVED')} disabled={reviewingId === l.id} className="ws-btn-primary">
              {reviewingId === l.id && reviewingAs === 'APPROVED' ? <Spinner className="w-4" /> : <Check className="h-4 w-4" />} Approve
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2">
            <span className={config.cls}>{config.label}</span>
            {l.status === 'PENDING' && l.user_id === user?.id && (
              <button type="button" onClick={() => handleCancelLeave(l.id)} disabled={reviewingId === l.id} className="ws-btn-secondary">
                {reviewingId === l.id && <Spinner className="w-4" />} Cancel request
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6">
      <PageHeader
        title="Leave"
        description={canApproveLeave ? 'Decide what is waiting, and look back at earlier requests.' : 'Ask for time off and see where your requests stand.'}
        actions={isOwner ? (
          <button type="button" onClick={() => setShowRules(true)} className="ws-btn-secondary">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Leave rules
          </button>
        ) : (
          <button type="button" onClick={() => setShowModal(true)} className="ws-btn-primary">
            <Plus className="h-4 w-4" /> Apply for leave
          </button>
        )}
      />

      <Overview
        headline={canApproveLeave
          ? (waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'request needs' : 'requests need'} your decision` : 'Nothing to decide')
          : (count('PENDING') ? `${count('PENDING')} ${count('PENDING') === 1 ? 'request' : 'requests'} waiting for an answer` : 'No request is waiting')}
        note={canApproveLeave ? `${awayToday} away on leave today` : null}
      />

      {balances?.me && <MyDaysLeft types={balances.me} year={balances.year} />}

      {canApproveLeave && (
        <section className="ws-section overflow-hidden" aria-labelledby="leave-waiting">
          <h2 id="leave-waiting" className="border-b border-line px-4 py-3 text-sm font-semibold text-fg sm:px-5">
            Waiting for your decision <span className="font-normal text-fg-3">{waiting.length}</span>
          </h2>
          {waiting.length === 0
            ? <EmptyState small scene="rest" title="Nothing to decide. New requests appear here." />
            : <ul className="divide-y divide-line">{waiting.map((l) => row(l, true))}</ul>}
        </section>
      )}

      {balances?.rules && <TeamDaysLeft people={balances.people} onEdit={isOwner ? setPerson : undefined} />}
      {isOwner && balances && !balances.rules && (
        <p className="px-4 text-sm text-fg-3 sm:px-5">Set your leave rules to see how many days each person has left.</p>
      )}

      {holidays && <Holidays companyId={companyId} holidays={holidays} today={todayKey} isOwner={isOwner} onChanged={() => reload({ quiet: true })} />}

      <section className="ws-section overflow-hidden" aria-labelledby="leave-record">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 sm:px-5">
          <h2 id="leave-record" className="text-sm font-semibold text-fg">{canApproveLeave ? 'All other requests' : 'Your requests'}</h2>
          <div className="max-w-full overflow-x-auto">
          <Segmented
            label="Filter requests"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: `All ${record.length}` },
              { value: 'PENDING', label: `Waiting ${count('PENDING')}` },
              { value: 'APPROVED', label: `Approved ${count('APPROVED')}` },
              { value: 'REJECTED', label: `Rejected ${count('REJECTED')}` },
            ]}
          />
          </div>
        </div>
        {shown.length === 0
          ? <EmptyState small scene="leave" title={record.length === 0 ? 'No requests yet.' : 'No requests with this status.'} />
          : <ul className="ws-stagger divide-y divide-line">{shown.map((l) => row(l, false))}</ul>}
      </section>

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
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setNewLeave({ ...newLeave, startDate: e.target.value })}
                className="ws-input w-full"
              />
            </div>
            <div className="space-y-1">
              <label className="mb-1.5 block text-xs font-medium text-fg-2">Last day</label>
              <input
                type="date" required
                value={newLeave.endDate}
                min={newLeave.startDate || new Date().toISOString().split('T')[0]}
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
