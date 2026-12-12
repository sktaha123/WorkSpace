import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldCheck, Check, X, FileImage, Calendar, ExternalLink, AlertCircle, RefreshCw, Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import AccessRestricted from '../components/AccessRestricted';

const PRIORITY_STYLES = {
  CRITICAL: 'bg-bad-soft text-bad border border-bad/30',
  HIGH: 'bg-warn-soft text-warn border border-warn/30',
  MEDIUM: 'bg-accent-soft text-accent-text border border-accent/30',
  LOW: 'bg-surface-2 text-fg-2 border border-line',
};

export default function TaskVerifications() {
  const { activeCompany, userRole, isSuperAdmin, user } = useAuth();
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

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
        toast.success(action === 'APPROVE' ? 'Task approved' : 'Task verification rejected.');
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

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      
      {/* Main Content */}
      <div className={selectedImage ? 'hidden' : 'space-y-6'}>
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-line">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-fg tracking-tight flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-accent-text" />
              <span>Needs your review</span>
              {verifications.length > 0 && (
                <span className="text-xs font-extrabold bg-accent text-white px-2.5 py-0.5 rounded-full">
                  {verifications.length} Pending
                </span>
              )}
            </h1>
            <p className="text-xs text-fg-3 font-medium mt-1">
              Review proof-of-work images and notes submitted by employees before marking tasks completed
            </p>
          </div>

          <button
            onClick={fetchVerifications}
            className="ws-btn-secondary py-2 px-3.5 text-xs font-bold gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Content Area */}
        {loading ? (
          <CardSkeleton count={3} />
        ) : verifications.length === 0 ? (
          <div className="bg-surface border border-line rounded-3xl p-12 text-center max-w-md mx-auto space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-accent/20 text-accent-text flex items-center justify-center mx-auto">
              <FileImage className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-fg">Nothing to review</h3>
            <p className="text-xs text-fg-3 font-medium">
              Tasks submitted for approval will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {verifications.map(task => {
              const isProcessing = reviewingId === task.id;

              return (
                <div
  key={task.id}
  className="bg-surface border border-line rounded-2xl p-4 hover:border-line-strong transition-colors flex flex-col"
>
  {/* Top Row: Project tag */}
  {task.projects && (
    <span className="self-start text-[10px] font-bold text-accent-text bg-accent/15 px-2 py-0.5 rounded-md mb-2.5">
      {task.projects.name}
    </span>
  )}

  {/* Task Title */}
  <h3 className="text-sm font-bold text-fg leading-snug mb-3">{task.title}</h3>

  {/* Assignee row — no box, just inline */}
  <div className="flex items-center gap-2 mb-3.5">
    <div className="w-6 h-6 rounded-full bg-inverse text-inverse-fg font-semibold text-[10px] flex items-center justify-center shrink-0">
      {task.assignee?.name?.charAt(0) || 'A'}
    </div>
    <p className="text-xs font-semibold text-fg-2 truncate">{task.assignee?.name || 'Assigned Employee'}</p>
    <span className="text-[10px] text-fg-3">· submitted for review</span>
  </div>

  {/* Image Proof */}
  {task.verification_image_url ? (
    <div
      onClick={() => setSelectedImage(task.verification_image_url)}
      className="relative rounded-lg overflow-hidden bg-inverse group cursor-pointer aspect-video mb-3"
    >
      <img
        src={task.verification_image_url}
        alt="Proof of work"
        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
      />
      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white gap-1.5 font-semibold text-xs">
        <ExternalLink className="w-3.5 h-3.5" />
        <span>Click to Expand</span>
      </div>
    </div>
  ) : (
    <div className="py-3 text-center text-fg-3 text-xs font-medium border border-dashed border-line rounded-lg mb-3">
      No image uploaded
    </div>
  )}

  {/* Employee Note — left-border accent instead of a full box */}
  {task.verification_note && (
    <div className="border-l-2 border-line pl-2.5 mb-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-3 mb-0.5">Employee note</p>
      <p className="text-xs text-fg-2 leading-relaxed">{task.verification_note}</p>
    </div>
  )}

  {/* Footer Action Buttons. Only an Owner may review their own work. */}
  {task.assigned_to === user?.id && userRole !== 'OWNER' && !isSuperAdmin ? (
    <p className="pt-3 border-t border-line mt-auto text-xs font-medium text-fg-3">
      You cannot review your own work. Another manager will review it.
    </p>
  ) : (
    <div className="flex items-center gap-2 pt-3 border-t border-line mt-auto">
      <button
        onClick={() => { setRejectReason(''); setRejectTarget(task); }}
        disabled={isProcessing}
        className="flex-1 py-2 rounded-lg text-bad hover:bg-bad-soft text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
        <span>Reject</span>
      </button>

      <button
        onClick={() => handleReview(task.id, 'APPROVE')}
        disabled={isProcessing}
        className="flex-1 py-2 rounded-lg bg-accent hover:bg-fg-3 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
      >
        <Check className="w-3.5 h-3.5" />
        <span>{isProcessing ? 'Approving...' : 'Approve'}</span>
      </button>
    </div>
  )}
</div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject reason dialog: the server requires a reason, and the assignee sees it. */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40"
          onClick={() => reviewingId ? null : setRejectTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-title"
            className="w-full max-w-md bg-surface rounded-2xl shadow-xl border border-line p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="reject-title" className="text-sm font-bold text-fg">Request revision</h3>
            <p className="text-xs text-fg-3">
              Tell the assignee what needs to change on &ldquo;{rejectTarget.title}&rdquo;. They will see this message.
            </p>
            <textarea
              autoFocus
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Reason for rejection"
              className="w-full rounded-lg border border-line p-2.5 text-xs text-fg focus:outline-none focus:ring-2 focus:ring-line-strong"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setRejectTarget(null)}
                disabled={Boolean(reviewingId)}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-fg-2 hover:bg-surface-2 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleReview(rejectTarget.id, 'REJECT', rejectReason.trim())}
                disabled={Boolean(reviewingId) || rejectReason.trim().length < 3}
                className="px-3 py-2 rounded-lg text-xs font-bold text-white bg-bad hover:bg-bad disabled:opacity-50 cursor-pointer"
              >
                {reviewingId ? 'Rejecting...' : 'Reject task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Preview Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-[100]  flex flex-col items-center  justify-center p-4   min-h-screen animate-fade-in overflow-y-auto"
          onClick={() => setSelectedImage(null)}
        >
          <div 
            className="relative max-w-5xl max-h-[85vh] overflow-hidden rounded-3xl shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={selectedImage}
              alt="Full size proof"
              className="max-h-[80vh] w-auto max-w-full object-contain mx-auto rounded-2xl"
            />
            {/* Top-Right Action Controls */}
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                onClick={() => handleDownloadImage(selectedImage, `task-proof-${Date.now()}.jpg`)}
                title="Download Image"
                className="bg-black/80 hover:bg-inverse text-white p-2.5 rounded-full transition shadow-lg border border-line-strong/50 cursor-pointer"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSelectedImage(null)}
                title="Close Modal"
                className="bg-black/80 hover:bg-inverse text-white p-2.5 rounded-full transition shadow-lg border border-line-strong/50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}