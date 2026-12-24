import Avatar from '../components/ui/Avatar';
import { useIsPhone } from '../hooks/useIsPhone';
import SwipeRow from '../components/phone/SwipeRow';
import { useConfirm } from '../context/confirmStore';
import Overview from '../components/phone/Overview';
import { WAIT, sentAt, waitOf } from '../utils/review';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import API from '../services/api';
import {
  Check, ChevronRight, X, RefreshCw, Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SkeletonBody } from '../components/SkeletonLoader';
import AccessRestricted from '../components/AccessRestricted';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import { usePermissions } from '../hooks/usePermissions';

export default function TaskVerifications() {
  const confirm = useConfirm();
  const { activeCompany, userRole, isSuperAdmin, user } = useAuth();
  const companyId = activeCompany?.id;
  const [verifications, setVerifications] = useState([]);
  const [reviewingId, setReviewingId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const isPhone = useIsPhone();
  const [selectedId, setSelectedId] = useState(null);
  const [wait, setWait] = useState(null); // phones: the overview filters the list by how long work has waited

  const { canReviewWork: canReview } = usePermissions();

  const load = useCallback(async () => {
    // Employees get the Access restricted screen and never call the endpoint (it would answer 403).
    if (!canReview) return null;
    const res = await API.get(`/companies/${companyId}/tasks/verifications/pending`);
    return () => setVerifications(res.data.verifications || []);
  }, [companyId, canReview]);
  const { loading, failed, refreshing, reload } = useLoad(load, ['tasks']);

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

  // From a swipe, so without having opened the work: say what is about to happen.
  const approveFromList = async (task) => {
    const proof = task.verification_image_url ? 'Proof is attached. Open the task to look at it first.' : 'No proof was attached.';
    if (await confirm({ title: 'Approve this work?', message: `"${task.title}" will be marked done. ${proof}`, confirmLabel: 'Approve' })) handleReview(task.id, 'APPROVE');
  };

  if (!canReview) {
    return <AccessRestricted message="Only Managers, department managers, Admins and Owners can review finished work." />;
  }

  // Desktop always shows one task beside the list. A phone shows the list until one is chosen.
  const selected = verifications.find((task) => task.id === selectedId) || (isPhone ? null : verifications[0]) || null;
  const who = (task) => task?.assignee?.name || task?.assignee?.username || 'Someone';
  const isOwnWork = (task) => task.assigned_to === user?.id && userRole !== 'OWNER' && !isSuperAdmin;
  const ownWork = selected && isOwnWork(selected);
  const forMe = verifications.filter((task) => !isOwnWork(task)).length;
  const waitCount = (key) => verifications.filter((task) => waitOf(task).key === key).length;
  // Phones: the longest wait first, so the top row is the one to open.
  const listed = isPhone
    ? verifications.filter((task) => !wait || !waitCount(wait) || waitOf(task).key === wait).sort((a, b) => sentAt(a) - sentAt(b))
    : verifications;
  const busy = selected && reviewingId === selected.id;

  const detail = selected && (
    <>
            <div className="border-b border-line p-4 sm:p-5">
              <h2 className="font-display text-2xl font-medium leading-tight tracking-[-0.02em] text-fg">{selected.title}</h2>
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

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4 max-lg:*:flex-1 sm:px-5">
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
    </>
  );

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Reviews"
        description="Finished work waiting for your decision. Approve it, or send it back with a reason."
        actions={(
          <button type="button" onClick={() => reload()} className="ws-btn-secondary max-lg:hidden">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        )}
      />

      {loading ? (
        <SkeletonBody shape="split" overview />
      ) : failed ? (
        <LoadFailed onRetry={reload} />
      ) : verifications.length === 0 ? (
        <div className="ws-section px-6 py-12 text-center">
          <p className="text-sm font-semibold text-fg">Nothing to review</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-fg-3">When someone sends finished work for approval, it waits here.</p>
        </div>
      ) : (
        <>
        <Overview
          headline={forMe ? `${forMe} ${forMe === 1 ? 'task needs' : 'tasks need'} your decision` : 'Nothing here needs you'}
          note={forMe < verifications.length ? `${verifications.length - forMe} of your own ${verifications.length - forMe === 1 ? 'is' : 'are'} with another manager.` : null}
          segments={Object.entries(WAIT).map(([key, meta]) => ({ key, ...meta, value: waitCount(key) }))}
          selected={waitCount(wait) ? wait : null}
          onSelect={setWait}
        />
        <div className="grid grid-cols-1 items-start gap-y-8 lg:gap-x-14 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="ws-section ws-stagger max-lg:divide-y max-lg:divide-line max-lg:border-y max-lg:border-line lg:space-y-px lg:p-2" aria-label="Waiting for review">
            {listed.map((task) => {
              const active = task.id === selected?.id;
              const waited = waitOf(task);
              return (
                <SwipeRow key={task.id} action={isOwnWork(task) ? null : { label: 'Approve', run: () => approveFromList(task) }}>
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => setSelectedId(task.id)}
                    className={`relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors sm:px-5 lg:rounded-lg lg:px-3 lg:py-2.5 ${active ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
                  >
                    {active && <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-0.5 bg-accent-text" />}
                    <Avatar name={who(task)} src={task.assignee?.avatar_url} size="sm" />
                    <span className="min-w-0 max-lg:flex-1">
                      <span className="block truncate text-sm text-fg">{task.title}</span>
                      <span className="block truncate text-xs text-fg-3">{who(task)}{task.projects?.name ? ` · ${task.projects.name}` : ''}</span>
                      <span className="mt-0.5 block text-xs text-fg-3 lg:hidden">
                        <span className={waited.key === 'LATE' ? 'text-bad' : waited.key === 'DAY' ? 'text-warn' : ''}>{waited.text}</span>
                        {` · ${task.verification_image_url ? 'Proof attached' : 'No proof'}`}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-3 lg:hidden" aria-hidden="true" />
                  </button>
                </SwipeRow>
              );
            })}
          </ul>

          {selected && !isPhone && <article key={selected.id} className="ws-section animate-fade-in overflow-hidden" aria-label={selected.title}>{detail}</article>}
        </div>
        </>
      )}

      <Modal isOpen={isPhone && Boolean(selected)} onClose={() => setSelectedId(null)} title="Review" variant="sheet">
        <div className="-mx-5 -my-4">{detail}</div>
      </Modal>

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
