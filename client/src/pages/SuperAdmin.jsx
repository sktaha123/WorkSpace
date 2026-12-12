import React, { useState, useEffect, useCallback } from 'react';
import API from '../services/api';
import {
  ShieldAlert, Building2, Check, X, ExternalLink, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';
import AccessRestricted from '../components/AccessRestricted';
import { useAuth } from '../context/AuthContext';

export default function SuperAdmin() {
  const { isSuperAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('companies');
  const [companies, setCompanies] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);

  // Rejection Modal State
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchGlobalData = useCallback(async () => {
    try {
      const [compRes, verifRes] = await Promise.all([
        API.get('/superadmin/companies'),
        API.get('/superadmin/verifications'),
      ]);

      if (compRes.data.success) {
        setCompanies(compRes.data.companies || []);
        setStats(compRes.data.stats || {});
      }

      if (verifRes.data.success) {
        setVerifications(verifRes.data.verifications || []);
      }
    } catch (err) {
      console.error('Super admin error:', err);
      toast.error('Super Admin authorization required.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) fetchGlobalData();
  }, [fetchGlobalData, isSuperAdmin]);

  const handleToggleStatus = async (companyId, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const res = await API.patch(`/superadmin/companies/${companyId}/status`, { status: nextStatus });
      if (res.data.success) {
        toast.success(`Company ${nextStatus.toLowerCase()}!`);
        fetchGlobalData();
      }
    } catch (err) {
      console.error('Toggle status error:', err);
      toast.error('Failed to change company status.');
    }
  };

  const handleReviewVerification = async (id, status, reason = '') => {
    setSubmittingReview(true);
    try {
      const res = await API.patch(`/superadmin/verifications/${id}/review`, {
        status,
        rejectionReason: reason,
      });

      if (res.data.success) {
        toast.success(res.data.message);
        setRejectingId(null);
        setRejectionReason('');
        fetchGlobalData();
      }
    } catch (err) {
      console.error('Review verification error:', err);
      toast.error(err.response?.data?.message || 'Failed to review verification.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!isSuperAdmin) {
    return <AccessRestricted message="The Super Admin panel is for platform administrators only." />;
  }

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-fg tracking-tight flex items-center gap-2.5">
            <ShieldAlert className="w-7 h-7 text-warn shrink-0" />
            <span>Super Admin Global Control Panel</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-3 font-medium mt-1">
            Platform governance, tenant moderation & company verification request processing
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-fg-3">Total Companies</span>
          <p className="text-3xl font-black tracking-tight text-fg">{stats.totalCompanies || 0}</p>
        </div>
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-fg-3">Verified Companies</span>
          <p className="text-3xl font-black tracking-tight text-ok">{stats.verifiedCompanies || 0}</p>
        </div>
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-fg-3">Pending Verifications</span>
          <p className="text-3xl font-black tracking-tight text-warn">{stats.pendingVerifications || 0}</p>
        </div>
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-fg-3">Platform Users</span>
          <p className="text-3xl font-black tracking-tight text-fg">{stats.totalUsers || 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-line">
        <button
          onClick={() => setActiveTab('companies')}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold transition border-b-2 ${
            activeTab === 'companies'
              ? 'border-fg text-fg bg-surface'
              : 'border-transparent text-fg-3 hover:text-fg'
          }`}
        >
          All Companies ({companies.length})
        </button>

        <button
          onClick={() => setActiveTab('verifications')}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold transition border-b-2 flex items-center gap-2 ${
            activeTab === 'verifications'
              ? 'border-fg text-fg bg-surface'
              : 'border-transparent text-fg-3 hover:text-fg'
          }`}
        >
          <span>Verification Applications</span>
          {stats.pendingVerifications > 0 && (
            <span className="text-[10px] font-bold bg-warn-soft text-warn px-2 py-0.5 rounded-full">
              {stats.pendingVerifications} Pending
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Companies Table */}
      {activeTab === 'companies' && (
        <div className="ws-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs font-bold uppercase tracking-wider bg-surface-2 text-fg-3 border-b border-line">
                <tr>
                  <th className="p-4">Company Name</th>
                  <th className="p-4">Owner</th>
                  <th className="p-4">Unique ID</th>
                  <th className="p-4">Verification</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {companies.map((c) => {
                  const owner = c.owner || {};
                  const isActive = c.status === 'ACTIVE';
                  return (
                    <tr key={c.id} className="hover:bg-surface-2/80 transition-colors">
                      <td className="p-4 font-extrabold text-fg flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-accent-text" />
                        <span>{c.name}</span>
                      </td>
                      <td className="p-4 text-fg-2 font-medium">
                        {owner.name || 'Owner'} ({owner.email || '—'})
                      </td>
                      <td className="p-4 font-mono text-xs font-bold text-fg-2">
                        {c.uniqueId || c.unique_id}
                      </td>
                      <td className="p-4">
                        <span className={`ws-badge text-[9px] ${c.is_verified ? 'ws-badge-neon' : 'ws-badge-gray'}`}>
                          {c.verification_status || (c.is_verified ? 'VERIFIED' : 'UNVERIFIED')}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`ws-badge ${isActive ? 'ws-badge-green' : 'ws-badge-red'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="p-4">
                        <button
                          onClick={() => handleToggleStatus(c.id, c.status)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                            isActive
                              ? 'bg-bad-soft text-bad hover:bg-bad-soft'
                              : 'bg-ok-soft text-ok hover:bg-ok-soft'
                          }`}
                        >
                          {isActive ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Verification Requests */}
      {activeTab === 'verifications' && (
        <div className="ws-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs font-bold uppercase tracking-wider bg-surface-2 text-fg-3 border-b border-line">
                <tr>
                  <th className="p-4">Company</th>
                  <th className="p-4">Identity Holder</th>
                  <th className="p-4">Registration No.</th>
                  <th className="p-4">Document Links</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Review Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {verifications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-fg-3 font-medium text-xs">
                      No verification requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  verifications.map((v) => (
                    <tr key={v.id} className="hover:bg-surface-2/80 transition-colors">
                      <td className="p-4 font-extrabold text-fg">
                        {v.company?.name}
                        <span className="block text-[10px] text-fg-3 font-mono font-normal">{v.company?.unique_id}</span>
                      </td>

                      <td className="p-4 text-fg-2 font-semibold">
                        {v.identity_holder_name}
                        <span className="block text-[10px] text-fg-3">By: {v.applicant?.name || v.applicant?.username}</span>
                      </td>

                      <td className="p-4 font-mono text-xs font-bold text-fg">
                        {v.business_registration_number}
                      </td>

                      <td className="p-4 space-y-1 text-xs">
                        {v.company_document_link && (
                          <a
                            href={v.company_document_link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent-text font-bold hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Company Doc
                          </a>
                        )}
                      </td>

                      <td className="p-4">
                        <span className={`ws-badge ${
                          v.status === 'APPROVED' ? 'ws-badge-neon' : v.status === 'REJECTED' ? 'ws-badge-red' : 'ws-badge-amber'
                        }`}>
                          {v.status}
                        </span>
                      </td>

                      <td className="p-4">
                        {v.status === 'PENDING' ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleReviewVerification(v.id, 'APPROVED')}
                              disabled={submittingReview}
                              className="px-3 py-1.5 rounded-lg bg-ok hover:bg-ok text-white font-extrabold text-xs flex items-center gap-1 shadow-2xs transition disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => setRejectingId(v.id)}
                              disabled={submittingReview}
                              className="px-3 py-1.5 rounded-lg bg-bad-soft hover:bg-bad-soft text-bad font-extrabold text-xs flex items-center gap-1 transition disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-fg-3 font-medium">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingId && (
        <Modal isOpen={true} onClose={() => setRejectingId(null)} title="Decline Verification Request">
          <div className="space-y-4">
            <p className="text-xs text-fg-2 font-medium">
              Please provide a reason for declining this verification request. This reason will be sent to company admins.
            </p>

            <div>
              <label className="ws-label">Rejection Reason *</label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={e => setRejectionReason(e.target.value)}
                placeholder="e.g. Business registration document link was inaccessible or expired."
                className="ws-input resize-none"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingId(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-fg-2 hover:bg-surface-2"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleReviewVerification(rejectingId, 'REJECTED', rejectionReason)}
                disabled={submittingReview || !rejectionReason.trim()}
                className="px-4 py-2 rounded-xl bg-bad hover:bg-bad text-white font-extrabold text-xs transition disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
