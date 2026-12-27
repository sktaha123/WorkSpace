import Avatar from '../components/ui/Avatar';
import { useIsPhone } from '../hooks/useIsPhone';
import SwipeRow from '../components/phone/SwipeRow';
import { useConfirm } from '../context/confirmStore';
import Overview from '../components/phone/Overview';
import { WAIT, sentAt, waitOf } from '../utils/review';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import API from '../services/api';
import {
  Check, ChevronRight, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SkeletonBody } from '../components/SkeletonLoader';
import AccessRestricted from '../components/AccessRestricted';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import { PhotoGrid } from '../components/photos/WorkPhotos';
import { placeOf } from '../components/tasks/taskMeta';
import TaskNotes from '../components/tasks/TaskNotes';
import StepRows from '../components/tasks/StepRows';
import TaskExtras from '../components/work/TaskExtras';
import SendReceipt from '../components/receipts/SendReceipt';
import { usePermissions } from '../hooks/usePermissions';

// Work sent before photos were kept one by one has a single picture and no time.
const photosOf = (task) => (task.photos?.length ? task.photos : task.verification_image_url ? [{ id: task.id, kind: 'AFTER', url: task.verification_image_url }] : []);

const photoText = (task) => (photosOf(task).length === 1 ? '1 photo' : `${photosOf(task).length} photos`);

export default function TaskVerifications() {
  const confirm = useConfirm();
  const { activeCompany, userRole, user } = useAuth();
  const companyId = activeCompany?.id;
  const [verifications, setVerifications] = useState([]);
  const [reviewingId, setReviewingId] = useState(null);
  const [forCustomer, setForCustomer] = useState(null); // approved just now, to send on
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const isPhone = useIsPhone();
  const [selectedId, setSelectedId] = useState(null);
  const [wait, setWait] = useState(null); // phones: the overview filters the list by how long work has waited

  const { canReviewWork: canReview, may, mayAll } = usePermissions();

  const load = useCallback(async () => {
    // Employees get the Access restricted screen and never call the endpoint (it would answer 403).
    if (!canReview) return null;
    const res = await API.get(`/companies/${companyId}/tasks/verifications/pending`);
    return () => setVerifications(res.data.verifications || []);
  }, [companyId, canReview]);
  const { loading, failed, reload } = useLoad(load, ['tasks']);

  const handleReview = async (taskId, action, { reason, customer = false } = {}) => {
    setReviewingId(taskId);
    try {
      const res = await API.post(
        `/companies/${activeCompany.id}/tasks/${taskId}/verify/review`,
        action === 'REJECT' ? { action, reason } : { action },
      );
      if (res.data.success) {
        toast.success(action === 'APPROVE' ? 'Approved' : `Sent back to ${who(verifications.find((t) => t.id === taskId))}`);
        if (customer) setForCustomer(verifications.find((t) => t.id === taskId));
        setVerifications(prev => prev.filter(t => t.id !== taskId));
        setRejectTarget(null);
        setRejectReason('');
      }
    } catch (err) {
      console.error('Error reviewing task:', err);
      toast.error(err.response?.data?.message || 'Could not save your answer. Try again.');
    } finally {
      setReviewingId(null);
    }
  };

  // From a swipe, so without having opened the work: say what is about to happen.
  const approveFromList = async (task) => {
    const proof = photosOf(task).length ? 'Open the task to see the photos first.' : 'No photo was sent.';
    if (await confirm({ title: 'Approve this work?', message: `"${task.title}" will be marked done. ${proof}`, confirmLabel: 'Approve' })) handleReview(task.id, 'APPROVE');
  };

  if (!canReview) {
    return <AccessRestricted message="You do not approve work here. The owner decides who does." />;
  }

  // Desktop always shows one task beside the list. A phone shows the list until one is chosen.
  const selected = verifications.find((task) => task.id === selectedId) || (isPhone ? null : verifications[0]) || null;
  const who = (task) => task?.assignee?.name || task?.assignee?.username || 'Someone';
  const isOwnWork = (task) => task.assigned_to === user?.id && userRole !== 'OWNER';
  const sends = (task) => mayAll('CUSTOMERS_SEND') || (may('CUSTOMERS_SEND') && task.assigned_to !== user?.id);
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
              <h2 className="text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{selected.title}</h2>
              <p className="mt-1 text-sm text-fg-3">
                Sent by {who(selected)}{selected.customer ? `, for ${selected.customer}` : selected.projects?.name ? ` in ${selected.projects.name}` : ''}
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
              <dl className="divide-y divide-line text-sm empty:hidden"><TaskExtras key={selected.id} task={selected} canPrice={!ownWork} canFill={false} onChanged={() => reload({ quiet: true })} /></dl>
              {selected.subtasks?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-medium text-fg-3">Steps, and when each was ticked</h3>
                  <StepRows steps={selected.subtasks} />
                </div>
              )}
              <div>
                <h3 className="text-xs font-medium text-fg-3">Photos</h3>
                {photosOf(selected).length ? (
                  <div className="mt-2"><PhotoGrid key={selected.id} photos={photosOf(selected)} /></div>
                ) : (
                  <p className="mt-1 rounded-lg border border-dashed border-line px-3 py-4 text-sm text-fg-3">No photo was sent.</p>
                )}
              </div>
              <TaskNotes key={selected.id} companyId={companyId} taskId={selected.id} />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4 max-lg:*:flex-1 sm:px-5">
              {ownWork ? (
                <p className="mr-auto text-sm text-fg-3">You cannot review your own work. Someone above you will.</p>
              ) : (
                <>
                  <button type="button" onClick={() => { setRejectReason(''); setRejectTarget(selected); }} disabled={busy} className="ws-btn-secondary">
                    <X className="h-4 w-4" /> Send back
                  </button>
                  <button type="button" onClick={() => handleReview(selected.id, 'APPROVE')} disabled={busy} className={sends(selected) ? 'ws-btn-secondary' : 'ws-btn-primary'}>
                    <Check className="h-4 w-4" /> Approve
                  </button>
                  {sends(selected) && (
                    <button type="button" onClick={() => handleReview(selected.id, 'APPROVE', { customer: true })} disabled={busy} className="ws-btn-primary max-lg:min-h-12 max-lg:!basis-full">
                      {busy && <Spinner className="w-4" />} Approve and send to customer
                    </button>
                  )}
                </>
              )}
            </div>
    </>
  );

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Reviews"
        description="Finished work waiting for your decision. Approve it, or send it back with a reason."
      />

      {loading ? (
        <SkeletonBody shape="split" overview />
      ) : failed ? (
        <LoadFailed onRetry={reload} />
      ) : verifications.length === 0 ? (
        <EmptyState scene="reviews" title="Nothing to review" description="When someone sends finished work for approval, it waits here." />
      ) : (
        <>
        <Overview
          headline={forMe ? `${forMe} ${forMe === 1 ? 'task needs' : 'tasks need'} your decision` : 'Nothing here needs you'}
          note={forMe < verifications.length ? `${verifications.length - forMe} of your own ${verifications.length - forMe === 1 ? 'is' : 'are'} with someone above you.` : null}
          segments={Object.entries(WAIT).map(([key, meta]) => ({ key, ...meta, value: waitCount(key) }))}
          selected={waitCount(wait) ? wait : null}
          onSelect={setWait}
        />
        <div className="grid grid-cols-1 items-start gap-y-3 lg:gap-y-4 lg:gap-x-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="ws-section ws-stagger max-lg:divide-y max-lg:divide-line lg:space-y-px lg:p-2" aria-label="Waiting for review">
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
                    <Avatar name={who(task)} src={task.assignee?.avatar_url} size="sm" />
                    <span className="min-w-0 max-lg:flex-1">
                      <span className="block truncate text-sm text-fg">{task.title}</span>
                      <span className="block truncate text-xs text-fg-3">{who(task)}{placeOf(task) ? ` · ${placeOf(task)}` : ''}</span>
                      <span className="mt-0.5 block text-xs text-fg-3 lg:hidden">
                        <span className={waited.key === 'LATE' ? 'text-bad' : waited.key === 'DAY' ? 'text-warn' : ''}>{waited.text}</span>
                        {` · ${photosOf(task).length ? photoText(task) : 'No photo'}`}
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
              <button type="button" onClick={() => handleReview(rejectTarget.id, 'REJECT', { reason: rejectReason.trim() })} disabled={Boolean(reviewingId) || rejectReason.trim().length < 3} className="ws-btn-primary">
                {reviewingId ? <><Spinner className="w-4" /> Sending…</> : 'Send back'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {forCustomer && <SendReceipt company={activeCompany} task={forCustomer} onClose={() => setForCustomer(null)} />}
    </div>
  );
}
