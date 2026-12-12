import Avatar from '../components/ui/Avatar';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Check, X, RefreshCw, Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SkeletonBody } from '../components/SkeletonLoader';
import AccessRestricted from '../components/AccessRestricted';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';

export default function TaskVerifications() {
  const { activeCompany, userRole, isSuperAdmin, user } = useAuth();
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const canReview = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '') || isSuperAdmin;

  const fetchVerifications = useCallback(async () => {
    // Employees get the Access restricted screen and never call the endpoint (it would answer 403).
    if (!activeCompany || !canReview) { setLoading(false); return; }
    try {
      setLoading(true);
      const res = await API.get(`/companies/${activeCompany.id}/tasks/verifications/pending`);
      if (res.data.success) {
        setVerifications(res.data.verifications || []);
      }
    } catch (err) {
      console.error('Error fetching task verifications:', err);
      toast.error('Failed to load pending verifications.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany, canReview]);

  useEffect(() => {
    fetchVerifications();
  }, [fetchVerifications]);

  // Image Downloader Helper
  const handleDownloadImage = async (imageUrl, fileName = 'task-verification-proof.jpg') => {
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Image downloaded');
    } catch (err) {
      console.error('Download failed:', err);
      window.open(imageUrl, '_blank');
    }
  };

  const handleReview = async (taskId, action, reason) => {
    setReviewingId(taskId);
    try {
      const res = await API.post(
        `/companies/${activeCompany.id}/tasks/${taskId}/verify/review`,
        action === 'REJECT' ? { action, reason } : { action },
      );
      if (res.data.success) {
        toast.success(action === 'APPROVE' ? 'Task approved' : 'Sent back to the assignee');
        setVerifications(prev => prev.filter(t => t.id !== taskId));
        setRejectTarget(null);
        setRejectReason('');
      }
    } catch (err) {
      console.error('Error reviewing task:', err);
      toast.error(err.response?.data?.message || 'Failed to review verification.');
    } finally {
      setReviewingId(null);
    }
  };

  const isManagerOrAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '') || isSuperAdmin;

  if (!isManagerOrAdmin) {
    return <AccessRestricted message="Only Managers, Admins and Owners can review task verifications." />;
  }

  const selected = verifications.find((task) => task.id === selectedId) || verifications[0] || null;
  const who = (task) => task?.assignee?.name || task?.assignee?.username || 'Someone';
  const ownWork = selected && selected.assigned_to === user?.id && userRole !== 'OWNER' && !isSuperAdmin;
  const busy = selected && reviewingId === selected.id;

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Reviews"
        description="Finished work waiting for your decision. Approve it, or send it back with a reason."
        actions={(
          <button type="button" onClick={fetchVerifications} className="ws-btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        )}
      />

      {loading ? (
        <SkeletonBody shape="split" />
      ) : !selected ? (
        <div className="ws-card px-6 py-12 text-center">
          <p className="text-sm font-semibold text-fg">Nothing to review</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-fg-3">When someone sends finished work for approval, it waits here.</p>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="ws-card ws-stagger space-y-px p-2" aria-label="Waiting for review">
            {verifications.map((task) => {
              const active = task.id === selected.id;
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => setSelectedId(task.id)}
                    className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${active ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
                  >
                    {active && <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-0.5 bg-accent-text" />}
                    <Avatar name={who(task)} src={task.assignee?.avatar_url} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-fg">{task.title}</span>
                      <span className="block truncate text-xs text-fg-3">{who(task)}{task.projects?.name ? ` · ${task.projects.name}` : ''}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <article key={selected.id} className="ws-card animate-fade-in overflow-hidden" aria-label={selected.title}>
            <div className="border-b border-line p-4 sm:p-5">
              <h2 className="text-lg font-semibold text-fg">{selected.title}</h2>
              <p className="mt-1 text-sm text-fg-3">
                Sent by {who(selected)}{selected.projects?.name ? ` in ${selected.projects.name}` : ''}
              </p>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              {selected.description && (
                <div>
                  <h3 className="text-xs font-medium text-fg-3">What was asked</h3>
                  <p className="mt-1 whitespace-pre-line text-sm text-fg-2">{selected.description}</p>
                </div>
              )}
              {selected.verification_note && (
                <div>
                  <h3 className="text-xs font-medium text-fg-3">Note from {who(selected)}</h3>
                  <p className="mt-1 whitespace-pre-line text-sm text-fg-2">{selected.verification_note}</p>
                </div>
              )}
              <div>
                <h3 className="text-xs font-medium text-fg-3">Proof</h3>
                {selected.verification_image_url ? (
                  <button type="button" onClick={() => setSelectedImage(selected.verification_image_url)} className="mt-1 block w-full overflow-hidden rounded-lg border border-line bg-surface-2" aria-label="View the image full size">
                    <img src={selected.verification_image_url} alt="Proof of work" className="max-h-[360px] w-full object-contain" />
                  </button>
                ) : (
                  <p className="mt-1 rounded-lg border border-dashed border-line px-3 py-4 text-sm text-fg-3">No image was attached.</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4 sm:px-5">
              {ownWork ? (
                <p className="mr-auto text-sm text-fg-3">You cannot review your own work. Another manager will.</p>
              ) : (
                <>
                  <button type="button" onClick={() => { setRejectReason(''); setRejectTarget(selected); }} disabled={busy} className="ws-btn-secondary">
                    <X className="h-4 w-4" /> Send back
                  </button>
                  <button type="button" onClick={() => handleReview(selected.id, 'APPROVE')} disabled={busy} className="ws-btn-primary">
                    {busy ? <Spinner className="w-4" /> : <Check className="h-4 w-4" />} {busy ? 'Saving…' : 'Approve'}
                  </button>
                </>
              )}
            </div>
          </article>
        </div>
      )}

      {/* The server requires a reason, and the assignee sees it. */}
      <Modal isOpen={Boolean(rejectTarget)} onClose={() => { if (!reviewingId) setRejectTarget(null); }} title="Send back">
        {rejectTarget && (
          <div className="space-y-3">
            <p className="text-sm text-fg-3">Say what needs to change on &ldquo;{rejectTarget.title}&rdquo;. {who(rejectTarget)} will see this.</p>
            <textarea data-autofocus value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} maxLength={500} rows={4} aria-label="Reason" placeholder="What to change" className="ws-input w-full resize-none" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} disabled={Boolean(reviewingId)} className="ws-btn-secondary">Cancel</button>
              <button type="button" onClick={() => handleReview(rejectTarget.id, 'REJECT', rejectReason.trim())} disabled={Boolean(reviewingId) || rejectReason.trim().length < 3} className="ws-btn-primary">
                {reviewingId ? <><Spinner className="w-4" /> Sending…</> : 'Send back'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(selectedImage)} onClose={() => setSelectedImage(null)} title="Proof of work" maxWidth="max-w-4xl">
        {selectedImage && (
          <div className="space-y-3">
            <img src={selectedImage} alt="Proof of work, full size" className="mx-auto max-h-[65vh] w-auto max-w-full object-contain" />
            <div className="flex justify-end">
              <button type="button" onClick={() => handleDownloadImage(selectedImage, `task-proof-${Date.now()}.jpg`)} className="ws-btn-secondary">
                <Download className="h-4 w-4" /> Download
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
