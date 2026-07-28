import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { CalendarDays, Plus, CheckCircle, XCircle, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

export default function LeavesPage() {
  const { activeCompany, companies, user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newLeave, setNewLeave] = useState({ leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' });

  const currentMembership = companies?.find(c => c.companies?.id === activeCompany?.id);
  const currentRole = currentMembership?.role || 'EMPLOYEE';
  const canManage = currentRole === 'OWNER' || currentRole === 'ADMIN' || currentRole === 'MANAGER';
  
  const displayedLeaves = leaves.filter(l => canManage || l.user_id === user?.id);

  const fetchLeaves = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/attendance/leaves`);
      if (res.data.success) {
        setLeaves(res.data.leaves || []);
      }
    } catch (err) {
      console.error('Error fetching leaves:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post(`/companies/${activeCompany.id}/attendance/leaves`, newLeave);
      if (res.data.success) {
        toast.success('Leave application submitted!');
        setShowModal(false);
        setNewLeave({ leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' });
        fetchLeaves();
      }
    } catch (err) {
      console.error('Error submitting leave:', err);
      toast.error('Failed to submit leave.');
    }
  };

  const handleReviewLeave = async (leaveId, status) => {
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/attendance/leaves/${leaveId}/review`, { status });
      if (res.data.success) {
        toast.success(`Leave ${status.toLowerCase()}!`);
        fetchLeaves();
      }
    } catch (err) {
      console.error('Error reviewing leave:', err);
      toast.error('Review failed.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <CalendarDays className="w-7 h-7 text-[#3f6212]" />
            <span>Leave Applications</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Submit time-off requests and review employee approvals for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        {currentRole !== 'OWNER' && (
          <button
            onClick={() => setShowModal(true)}
            className="ws-btn-primary shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Apply for Leave</span>
          </button>
        )}
      </div>

      {/* Leave cards list */}
      <div className="space-y-3.5">
        {displayedLeaves.length === 0 ? (
          <div className="ws-card p-12 text-center border-dashed max-w-lg mx-auto">
            <CalendarDays className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="font-extrabold text-slate-900">No leave requests found</p>
            <p className="text-xs text-slate-500 mt-1">Submit an application to request time off.</p>
          </div>
        ) : (
          displayedLeaves.map((l) => {
            const emp = l.profiles || l.User || {};
            const isApproved = l.status === 'APPROVED';
            const isRejected = l.status === 'REJECTED';
            return (
              <div
                key={l.id}
                className={`ws-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 ${
                  isApproved ? 'border-l-emerald-500' : isRejected ? 'border-l-red-500' : 'border-l-[#a3e635]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-base">
                      {emp.name || 'Employee'}
                    </span>
                    <span className="ws-badge ws-badge-gray">
                      {l.leaveType}
                    </span>
                    <span
                      className={`ws-badge ${
                        isApproved ? 'ws-badge-green' : isRejected ? 'ws-badge-red' : 'ws-badge-neon'
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    {l.reason}
                  </p>
                  <p className="text-xs font-mono text-slate-400 font-medium">
                    {l.startDate} → {l.endDate}
                  </p>
                </div>

                {l.status === 'PENDING' && canManage && l.user_id !== user?.id && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleReviewLeave(l.id, 'APPROVED')}
                      className="px-3.5 py-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 font-bold rounded-full text-xs transition flex items-center gap-1.5"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      onClick={() => handleReviewLeave(l.id, 'REJECTED')}
                      className="px-3.5 py-1.5 bg-red-100 text-red-700 hover:bg-red-200 font-bold rounded-full text-xs transition flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-100 animate-fade-in">
          <div className="ws-card max-w-md w-full mt-40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-lg font-extrabold text-slate-900">Apply for Leave</h3>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Leave Type</label>
                <select
                  value={newLeave.leaveType}
                  onChange={(e) => setNewLeave({ ...newLeave, leaveType: e.target.value })}
                  className="ws-input w-full"
                >
                  <option value="CASUAL">Casual Leave</option>
                  <option value="SICK">Sick Leave</option>
                  <option value="ANNUAL">Annual Leave</option>
                  <option value="MATERNITY">Maternity Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">Start Date</label>
                  <input
                    type="date" required
                    value={newLeave.startDate}
                    onChange={(e) => setNewLeave({ ...newLeave, startDate: e.target.value })}
                    className="ws-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">End Date</label>
                  <input
                    type="date" required
                    value={newLeave.endDate}
                    onChange={(e) => setNewLeave({ ...newLeave, endDate: e.target.value })}
                    className="ws-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Reason</label>
                <textarea
                  rows={3} required
                  value={newLeave.reason}
                  onChange={(e) => setNewLeave({ ...newLeave, reason: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="State reason for leave request..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="ws-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="ws-btn-primary text-xs">
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
