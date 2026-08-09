import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { CalendarDays, Plus, CheckCircle, XCircle, Clock, User, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';

const LEAVE_TYPE_LABELS = {
  CASUAL: 'Casual Leave',
  SICK: 'Sick Leave',
  ANNUAL: 'Annual Leave',
  MATERNITY: 'Maternity Leave',
};

const STATUS_CONFIG = {
  APPROVED: { cls: 'ws-badge ws-badge-green', label: 'Approved', borderCls: 'border-l-emerald-500' },
  REJECTED: { cls: 'ws-badge ws-badge-red', label: 'Rejected', borderCls: 'border-l-red-500' },
  PENDING:  { cls: 'ws-badge ws-badge-neon', label: 'Pending',  borderCls: 'border-l-[#a3e635]' },
};

const EMPTY_LEAVE = { leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' };

export default function LeavesPage() {
  const { user } = useAuth();
  const { isOwner, canApproveLeave } = usePermissions();
  const { activeCompany } = useAuth();

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [newLeave, setNewLeave] = useState(EMPTY_LEAVE);

  const fetchLeaves = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/attendance/leaves`);
      if (res.data.success) setLeaves(res.data.leaves || []);
    } catch (err) {
      console.error('Error fetching leaves:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchLeaves();
  }, [fetchLeaves]);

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
        toast.success('Leave application submitted!');
        setShowModal(false);
        setNewLeave(EMPTY_LEAVE);
        fetchLeaves();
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
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/attendance/leaves/${leaveId}/review`, { status });
      if (res.data.success) {
        toast.success(`Leave ${status === 'APPROVED' ? 'approved' : 'rejected'}!`);
        setLeaves(prev => prev.map(l => l.id === leaveId ? { ...l, status } : l));
      }
    } catch (err) {
      console.error('Error reviewing leave:', err);
      toast.error('Review failed. Please try again.');
    } finally {
      setReviewingId(null);
    }
  };

  const calculateDays = (start, end) => {
    if (!start || !end) return 1;
    const s = new Date(start);
    const e = new Date(end);
    const diff = Math.ceil((e - s) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 1;
  };

  const displayedLeaves = isOwner
    ? leaves
    : leaves.filter(l => canApproveLeave || l.user_id === user?.id);

  if (loading) {
    return (
      <div className="space-y-4 max-w-6xl mx-auto">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <CalendarDays className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Leave Applications</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            {isOwner
              ? `Review leave requests from ${activeCompany?.name} employees`
              : `Submit and track your leave requests for ${activeCompany?.name}`}
          </p>
        </div>

        {!isOwner && (
          <button onClick={() => setShowModal(true)} className="ws-btn-primary shrink-0">
            <Plus className="w-4 h-4" />
            <span>Apply for Leave</span>
          </button>
        )}
      </div>

      {/* Stats Row */}
      {canApproveLeave && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: 'Total Requests', value: displayedLeaves.length, cls: 'bg-slate-100 text-slate-700' },
            { label: 'Pending', value: displayedLeaves.filter(l => l.status === 'PENDING').length, cls: 'bg-[#a3e635]/20 text-[#3f6212]' },
            { label: 'Approved', value: displayedLeaves.filter(l => l.status === 'APPROVED').length, cls: 'bg-emerald-100 text-emerald-700' },
          ].map(stat => (
            <div key={stat.label} className={`ws-card p-4 flex items-center gap-3 ${stat.cls}`}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">{stat.label}</p>
                <p className="text-2xl font-extrabold mt-0.5">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Leave Cards */}
      <div className="space-y-3">
        {displayedLeaves.length === 0 ? (
          <div className="ws-card p-12 text-center border-dashed">
            <CalendarDays className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="font-extrabold text-slate-700 text-base">No leave requests</p>
            <p className="text-xs text-slate-500 mt-1">
              {isOwner ? 'No employee leave requests found.' : 'Submit an application to request time off.'}
            </p>
          </div>
        ) : (
          displayedLeaves.map(l => {
            const emp = l.profiles || {};
            const config = STATUS_CONFIG[l.status] || STATUS_CONFIG.PENDING;
            const isOwnLeave = l.user_id === user?.id;
            const canReview = canApproveLeave && l.status === 'PENDING' && !isOwnLeave;
            const leaveType = l.leave_type || l.leaveType || 'CASUAL';
            const startDate = l.start_date || l.startDate || '';
            const endDate = l.end_date || l.endDate || '';
            const totalDays = calculateDays(startDate, endDate);

            return (
              <div
                key={l.id}
                className={`ws-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 ${config.borderCls}`}
              >
                {/* Left Side: Avatar & Details */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0 mt-0.5">
                    {emp.avatar_url ? (
                      <img src={emp.avatar_url} alt="" className="w-full h-full object-cover rounded-full" />
                    ) : (
                      emp.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-sm">
                        {emp.name || 'Employee'}
                      </span>
                      {isOwnLeave && (
                        <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-1.5 py-0.5 rounded-full">
                          You
                        </span>
                      )}
                      <span className="ws-badge ws-badge-gray text-[10px]">
                        {LEAVE_TYPE_LABELS[leaveType] || leaveType}
                      </span>
                      <span className={`${config.cls} text-[10px]`}>
                        {config.label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 font-medium leading-relaxed">{l.reason}</p>
                  </div>
                </div>

                {/* Right Side: Dates & Action Buttons (Fills the blank space) */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                  {/* Date Range Badge */}
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl text-slate-600">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-[11px] font-mono font-semibold">{startDate} → {endDate}</span>
                    <span className="text-[10px] bg-slate-200/70 text-slate-700 font-bold px-1.5 py-0.5 rounded-md ml-1">
                      {totalDays} {totalDays === 1 ? 'day' : 'days'}
                    </span>
                  </div>

                  {/* Review buttons for admins */}
                  {canReview && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleReviewLeave(l.id, 'APPROVED')}
                        disabled={reviewingId === l.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 font-bold rounded-full text-xs transition disabled:opacity-50"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        onClick={() => handleReviewLeave(l.id, 'REJECTED')}
                        disabled={reviewingId === l.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 text-red-700 hover:bg-red-200 font-bold rounded-full text-xs transition disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Apply Leave Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setNewLeave(EMPTY_LEAVE); }}
        title="Apply for Leave"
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
                <div className="w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
              ) : 'Submit Application'}
            </button>
          </>
        }
      >
        <form id="leave-form" onSubmit={handleApplyLeave} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Leave Type</label>
            <select
              value={newLeave.leaveType}
              onChange={e => setNewLeave({ ...newLeave, leaveType: e.target.value })}
              className="ws-input w-full"
            >
              <option value="CASUAL">Casual Leave</option>
              <option value="SICK">Sick Leave</option>
              <option value="ANNUAL">Annual Leave</option>
              <option value="MATERNITY">Maternity Leave</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-slate-700 font-bold uppercase tracking-wide">Start Date *</label>
              <input
                type="date" required
                value={newLeave.startDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setNewLeave({ ...newLeave, startDate: e.target.value })}
                className="ws-input w-full"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-slate-700 font-bold uppercase tracking-wide">End Date *</label>
              <input
                type="date" required
                value={newLeave.endDate}
                min={newLeave.startDate || new Date().toISOString().split('T')[0]}
                onChange={e => setNewLeave({ ...newLeave, endDate: e.target.value })}
                className="ws-input w-full"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Reason *</label>
            <textarea
              rows={3} required
              value={newLeave.reason}
              onChange={e => setNewLeave({ ...newLeave, reason: e.target.value })}
              className="ws-input w-full resize-none"
              placeholder="State your reason for leave..."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}