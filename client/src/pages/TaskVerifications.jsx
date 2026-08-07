import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldCheck, Check, X, FileImage, User, Calendar, FolderKanban,
  ExternalLink, MessageSquare, AlertCircle, RefreshCw, Download, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

const PRIORITY_STYLES = {
  CRITICAL: 'bg-red-100 text-red-700 border border-red-200',
  HIGH: 'bg-amber-100 text-amber-700 border border-amber-200',
  MEDIUM: 'bg-blue-100 text-blue-700 border border-blue-200',
  LOW: 'bg-slate-100 text-slate-600 border border-slate-200',
};

export default function TaskVerifications() {
  const { activeCompany, userRole, isSuperAdmin } = useAuth();
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [approveTaskTarget, setApproveTaskTarget] = useState(null); // Stores task awaiting approval confirmation

  const fetchVerifications = useCallback(async () => {
    if (!activeCompany) return;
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
  }, [activeCompany]);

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
      toast.success('Image downloaded successfully!');
    } catch (err) {
      console.error('Download failed:', err);
      // Fallback for cross-origin issues
      window.open(imageUrl, '_blank');
    }
  };

  const handleReview = async (taskId, action) => {
    setReviewingId(taskId);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks/${taskId}/verify/review`, { action });
      if (res.data.success) {
        toast.success(action === 'APPROVE' ? 'Task approved and completed!' : 'Task verification rejected.');
        setVerifications(prev => prev.filter(t => t.id !== taskId));
      }
    } catch (err) {
      console.error('Error reviewing task:', err);
      toast.error(err.response?.data?.message || 'Failed to review verification.');
    } finally {
      setReviewingId(null);
      setApproveTaskTarget(null);
    }
  };

  const isManagerOrAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '') || isSuperAdmin;

  if (!isManagerOrAdmin) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center space-y-4">
        <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800">Access Restricted</h2>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Only Managers, Admins, and Owners have permission to review task verifications.
        </p>
      </div>
    );
  }

  const isAnyModalOpen = selectedImage || approveTaskTarget;

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-6 xl:px-8 space-y-6 animate-fade-in">
      
      {/* Main Content: Hidden when modal is open */}
      <div className={isAnyModalOpen ? 'hidden' : 'space-y-6'}>
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#3f6212]" />
              <span>Task Verifications</span>
              {verifications.length > 0 && (
                <span className="text-xs font-extrabold bg-[#a3e635] text-slate-950 px-2.5 py-0.5 rounded-full">
                  {verifications.length} Pending
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Review proof-of-work images and notes submitted by employees before marking tasks completed
            </p>
          </div>

          <button
            onClick={fetchVerifications}
            className="ws-btn-secondary py-2 px-3.5 text-xs font-bold gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Content Area */}
        {loading ? (
          <CardSkeleton count={3} />
        ) : verifications.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-3xl p-12 text-center max-w-md mx-auto space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#a3e635]/20 text-[#3f6212] flex items-center justify-center mx-auto">
              <FileImage className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">All Caught Up!</h3>
            <p className="text-xs text-slate-500 font-medium">
              There are no pending task verifications awaiting approval right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {verifications.map(task => {
              const isProcessing = reviewingId === task.id;

              return (
                <div
                  key={task.id}
                  className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3.5">
                    {/* Top Row: Priority & Project */}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${PRIORITY_STYLES[task.priority] || 'bg-slate-100 text-slate-700'}`}>
                        {task.priority}
                      </span>

                      {task.projects && (
                        <span className="text-[10px] font-extrabold text-[#3f6212] bg-[#a3e635]/20 px-2.5 py-0.5 rounded-full truncate max-w-[150px]">
                          {task.projects.name}
                        </span>
                      )}
                    </div>

                    {/* Task Title */}
                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{task.title}</h3>

                    {/* Assignee & Creator Info */}
                    <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {task.assignee?.name?.charAt(0) || 'A'}
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-900 text-xs truncate">{task.assignee?.name || 'Assigned Employee'}</p>
                        <p className="text-[10px] font-medium text-slate-400">Submitted for review</p>
                      </div>
                    </div>

                    {/* Image Proof Container */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <FileImage className="w-3.5 h-3.5 text-slate-500" />
                        <span>Submitted Image Proof</span>
                      </p>

                      {task.verification_image_url ? (
                        <div
                          onClick={() => setSelectedImage(task.verification_image_url)}
                          className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 group cursor-pointer aspect-video"
                        >
                          <img
                            src={task.verification_image_url}
                            alt="Proof of work"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white gap-1.5 font-bold text-xs">
                            <ExternalLink className="w-4 h-4" />
                            <span>Click to Expand</span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-2xl bg-slate-100 text-center text-slate-400 text-xs font-semibold">
                          No image uploaded
                        </div>
                      )}
                    </div>

                    {/* Employee Note */}
                    {task.verification_note && (
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-1">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          <span>Employee Note</span>
                        </p>
                        <p className="text-xs text-slate-700 font-medium leading-relaxed italic">
                          "{task.verification_note}"
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Footer Action Buttons */}
                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      onClick={() => handleReview(task.id, 'REJECT')}
                      disabled={isProcessing}
                      className="flex-1 py-2.5 px-3 rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-extrabold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Reject</span>
                    </button>

                    <button
                      onClick={() => setApproveTaskTarget(task)}
                      disabled={isProcessing}
                      className="flex-1 py-2.5 px-3 rounded-2xl border border-[#a3e635] bg-[#a3e635] hover:bg-[#8ee01a] text-slate-950 text-xs font-extrabold transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Image Preview Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50  flex flex-col items-center justify-center p-4 min-h-screen animate-fade-in"
          onClick={() => setSelectedImage(null)}
        >
          <div 
            className="relative max-w-5xl max-h-[90vh] overflow-hidden rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={selectedImage}
              alt="Full size proof"
              className="max-h-[85vh] w-auto max-w-full object-contain mx-auto rounded-2xl"
            />
            {/* Top-Right Action Controls */}
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                onClick={() => handleDownloadImage(selectedImage, `task-proof-${Date.now()}.jpg`)}
                title="Download Image"
                className="bg-slate-900/80 hover:bg-slate-900 text-white p-2.5 rounded-full transition shadow-lg border border-slate-700/50 cursor-pointer"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSelectedImage(null)}
                title="Close Modal"
                className="bg-slate-900/80 hover:bg-slate-900 text-white p-2.5 rounded-full transition shadow-lg border border-slate-700/50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approval & Image Deletion Warning Modal */}
      {approveTaskTarget && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setApproveTaskTarget(null)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setApproveTaskTarget(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Approve Task Verification?
              </h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Once approved, this task will be marked as completed and the submitted image proof will be <strong className="text-amber-700 font-bold">permanently deleted</strong>.
              </p>
            </div>

            {/* Downloader Card Inside Modal */}
            {approveTaskTarget.verification_image_url && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 truncate">
                  <FileImage className="w-5 h-5 text-slate-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-700 truncate">
                    Proof-of-work-image.jpg
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadImage(approveTaskTarget.verification_image_url, `verification-${approveTaskTarget.id}.jpg`)}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-extrabold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setApproveTaskTarget(null)}
                className="flex-1 py-2.5 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewingId === approveTaskTarget.id}
                onClick={() => handleReview(approveTaskTarget.id, 'APPROVE')}
                className="flex-1 py-2.5 px-4 rounded-2xl border border-[#a3e635] bg-[#a3e635] hover:bg-[#8ee01a] text-slate-950 text-xs font-extrabold transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{reviewingId === approveTaskTarget.id ? 'Approving...' : 'Confirm Approval'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}