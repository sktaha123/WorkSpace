import PageHeader from '../components/PageHeader';
import Segmented from '../components/ui/Segmented';
import React, { useState, useCallback } from 'react';
import API from '../services/api';
import {
  Building2, Check, X, ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import useLoad from '../hooks/useLoad';
import Problems from '../components/Problems';
import LoadFailed from '../components/LoadFailed';
import { useConfirm } from '../context/confirmStore';
import { PageSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';
import AccessRestricted from '../components/AccessRestricted';
import { useAuth } from '../context/AuthContext';

// 'PENDING' -> 'Pending'
const sentence = (value) => String(value || '').charAt(0) + String(value || '').slice(1).toLowerCase();

export default function SuperAdmin() {
  const { isSuperAdmin } = useAuth();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState('companies');
  const [companies, setCompanies] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [stats, setStats] = useState({});

  // Rejection Modal State
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const load = useCallback(async () => {
    if (!isSuperAdmin) return null;
    const [compRes, verifRes] = await Promise.all([
      API.get('/superadmin/companies'),
      API.get('/superadmin/verifications'),
    ]);
    return () => {
      setCompanies(compRes.data.companies || []);
      setStats(compRes.data.stats || {});
      setVerifications(verifRes.data.verifications || []);
    };
  }, [isSuperAdmin]);
  const { loading, failed, reload } = useLoad(load);

  const handleToggleStatus = async (companyId, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const { name = 'this company' } = companies.find((c) => c.id === companyId) || {};
    if (nextStatus === 'SUSPENDED' && !(await confirm({ title: `Suspend ${name}?`, message: 'Its people cannot use it until you turn it on again. Nothing is deleted.', confirmLabel: 'Suspend', tone: 'danger' }))) return;
    try {
      const res = await API.patch(`/superadmin/companies/${companyId}/status`, { status: nextStatus });
      if (res.data.success) {
        toast.success(nextStatus === 'ACTIVE' ? 'Company is active again' : 'Company suspended');
        reload({ quiet: true });
      }
    } catch (err) {
      console.error('Toggle status error:', err);
      toast.error(err.response?.data?.message || 'Could not change that. Try again.');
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
        reload({ quiet: true });
      }
    } catch (err) {
      console.error('Review verification error:', err);
      toast.error(err.response?.data?.message || 'Could not save your answer. Try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!isSuperAdmin) {
    return <AccessRestricted message="The Super Admin panel is for platform administrators only." />;
  }

  if (loading) {
    return <PageSkeleton />;
  }
  if (failed) return <LoadFailed onRetry={reload} />;

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Platform admin" description="Every company on Goalstrand, and the verification requests waiting for a decision." />

      <dl className="ws-section grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 sm:p-5">
        {[
          ['Companies', stats.totalCompanies, 'text-fg'],
          ['Verified', stats.verifiedCompanies, 'text-fg'],
          ['Waiting for review', stats.pendingVerifications, stats.pendingVerifications ? 'text-warn' : 'text-fg'],
          ['People', stats.totalUsers, 'text-fg'],
        ].map(([label, value, tone]) => (
          <div key={label}>
            <dt className="text-xs text-fg-3">{label}</dt>
            <dd className={`mt-0.5 font-display font-medium text-3xl tabular-nums ${tone}`}>{value || 0}</dd>
          </div>
        ))}
      </dl>

      <Segmented
        label="What to show"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'companies', label: `Companies (${companies.length})` },
          { value: 'verifications', label: `Verification requests (${verifications.length})` },
          { value: 'problems', label: 'Problems' },
        ]}
      />

      {/* Tab 1: Companies Table */}
      {activeTab === 'companies' && (
        <div className="ws-section overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-fg-3">
                <tr>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Owner</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Verification</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {companies.map((c) => {
                  const owner = c.owner || {};
                  const isActive = c.status === 'ACTIVE';
                  return (
                    <tr key={c.id} className="hover:bg-surface-2/80 transition-colors">
                      <td className="p-4 font-medium text-fg flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-fg-3" />
                        <span>{c.name}</span>
                      </td>
                      <td className="p-4 text-fg-2 font-medium">
                        {owner.name || 'Owner'} ({owner.email || 'no email'})
                      </td>
                      <td className="p-4 font-mono text-xs font-bold text-fg-2">
                        {c.uniqueId || c.unique_id}
                      </td>
                      <td className="p-4">
                        <span className={`ws-badge ${c.is_verified ? 'ws-badge-green' : 'ws-badge-gray'}`}>
                          {sentence(c.verification_status || (c.is_verified ? 'VERIFIED' : 'UNVERIFIED'))}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`ws-badge ${isActive ? 'ws-badge-green' : 'ws-badge-red'}`}>
                          {sentence(c.status)}
                        </span>
                      </td>
                      <td className="p-4">
                        {c.status !== 'CLOSED' && (
                          <button
                            onClick={() => handleToggleStatus(c.id, c.status)}
                            className={`ws-btn-secondary ${isActive ? 'text-bad' : ''}`}
                          >
                            {isActive ? 'Suspend' : 'Activate'}
                          </button>
                        )}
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
        <div className="ws-section overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-fg-3">
                <tr>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">ID holder</th>
                  <th className="px-4 py-3 font-medium">Registration no.</th>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Decision</th>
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
                      <td className="p-4 font-medium text-fg">
                        {v.company?.name}
                        <span className="block text-2xs text-fg-3 font-mono font-normal">{v.company?.unique_id}</span>
                      </td>

                      <td className="p-4 text-fg-2 font-semibold">
                        {v.identity_holder_name}
                        <span className="block text-2xs text-fg-3">By: {v.applicant?.name || v.applicant?.username}</span>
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
                            Open document
                          </a>
                        )}
                      </td>

                      <td className="p-4">
                        <span className={`ws-badge ${
                          v.status === 'APPROVED' ? 'ws-badge-green' : v.status === 'REJECTED' ? 'ws-badge-red' : 'ws-badge-amber'
                        }`}>
                          {sentence(v.status)}
                        </span>
                      </td>

                      <td className="p-4">
                        {v.status === 'PENDING' ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleReviewVerification(v.id, 'APPROVED')}
                              disabled={submittingReview}
                              className="ws-btn-primary"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => setRejectingId(v.id)}
                              disabled={submittingReview}
                              className="ws-btn-secondary text-bad"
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

      {activeTab === 'problems' && <Problems />}

      {/* Rejection Modal */}
      {rejectingId && (
        <Modal isOpen={true} onClose={() => setRejectingId(null)} title="Decline request">
          <div className="space-y-4">
            <p className="text-xs text-fg-2 font-medium">
              Say why this request is declined. The company admins will see it.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg-2">Reason</label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={e => setRejectionReason(e.target.value)}
                placeholder="e.g. Business registration document link was inaccessible or expired."
                className="ws-input w-full resize-none"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingId(null)}
                className="ws-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleReviewVerification(rejectingId, 'REJECTED', rejectionReason)}
                disabled={submittingReview || !rejectionReason.trim()}
                className="rounded-xl bg-bad px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                Decline request
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
