import Segmented from '../components/ui/Segmented';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { announceChange } from '../hooks/useLive';
import useLoad from '../hooks/useLoad';
import useSwitchCompany from '../hooks/useSwitchCompany';
import LoadFailed from '../components/LoadFailed';
import NoticeText from '../components/NoticeText';
import { noticeKind } from '../utils/noticeKinds';
import API from '../services/api';
import { Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageSkeleton } from '../components/SkeletonLoader';

const PAGE = 50;
const MOST = 100; // the server sends no more at once

// The kinds in utils/noticeKinds.js, in the order people look for them. Only those they have are offered.
const GROUPS = [['TASKS', 'Tasks'], ['TIME', 'Time'], ['PEOPLE', 'People'], ['COMPANY', 'Company']];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [total, setTotal] = useState(0);
  const [size, setSize] = useState(PAGE);
  const [activeTab, setActiveTab] = useState('ALL');
  const navigate = useNavigate();
  const { companies } = useAuth();
  const switchCompany = useSwitchCompany();

  const load = useCallback(async () => {
    const { data } = await API.get(`/notifications?limit=${size}`);
    return () => { setNotifications(data.notifications || []); setTotal(data.total || 0); };
  }, [size]);
  const { loading, failed, refreshing, reload } = useLoad(load, ['notifications']);

  const markLocally = (match, fields) => setNotifications((all) => all.map((n) => (match(n) ? { ...n, ...fields } : n)));

  // Opens at once; that it was read is saved meanwhile.
  const open = async (notice) => {
    if (!notice.is_read) {
      markLocally((n) => n.id === notice.id, { is_read: true });
      API.patch(`/notifications/${notice.id}/read`).then(() => announceChange('notifications'), (err) => console.error('Mark read error:', err));
    }
    if (!notice.link) return;
    // The link is about one company, so it opens there.
    const entered = await switchCompany(companies.find((c) => c.companies?.id === notice.company_id)?.companies);
    if (entered) navigate(notice.link.startsWith('/') ? notice.link : `/${notice.link}`);
  };

  const handleMarkAllAsRead = async () => {
    try {
      await API.patch('/notifications/read-all');
      markLocally(() => true, { is_read: true });
      announceChange('notifications');
      toast.success('All marked as read');
    } catch {
      toast.error('Could not mark them as read. Try again.');
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await API.delete(`/notifications/${id}`);
      setNotifications((all) => all.filter((n) => n.id !== id));
      setTotal((count) => count - 1);
      announceChange('notifications');
    } catch {
      toast.error('Could not delete that. Try again.');
    }
  };

  if (loading) {
    return <PageSkeleton width="max-w-3xl" />;
  }
  if (failed) return <LoadFailed onRetry={reload} />;

  const unread = notifications.filter((n) => !n.is_read).length;
  const present = new Set(notifications.map((n) => noticeKind(n).group));
  const tabs = [
    { value: 'ALL', label: 'All' },
    { value: 'UNREAD', label: unread ? `Unread ${unread}` : 'Unread' },
    ...GROUPS.filter(([id]) => present.has(id)).map(([value, label]) => ({ value, label })),
  ];
  const tab = tabs.some((t) => t.value === activeTab) ? activeTab : 'ALL'; // the last one of a kind was deleted
  const filtered = notifications.filter((n) => tab === 'ALL' || (tab === 'UNREAD' ? !n.is_read : noticeKind(n).group === tab));
  const dayLabel = (value) => {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  };
  // Newest first from the server, so days come out in order.
  const groups = filtered.reduce((acc, n) => {
    const label = dayLabel(n.created_at);
    const last = acc[acc.length - 1];
    if (last?.label === label) last.items.push(n);
    else acc.push({ label, items: [n] });
    return acc;
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread. Choose one to open what it is about.` : 'You have read everything.'}
        actions={unread > 0 && (
          <button type="button" onClick={handleMarkAllAsRead} className="ws-btn-secondary">
            <Check className="h-4 w-4" /> Mark all read
          </button>
        )}
      />

      {notifications.length > 0 && (
        <div className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
          <Segmented label="Filter notifications" value={tab} onChange={setActiveTab} options={tabs} />
        </div>
      )}

      {groups.length === 0 && (
        <EmptyState
          scene="inbox" title={tab === 'UNREAD' ? 'You have read everything' : 'Nothing here yet'}
          description={tab === 'UNREAD' ? 'New ones appear here.' : 'New tasks, approvals and requests appear here.'}
        />
      )}

      {groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h2 className="border-b border-line pb-2 text-sm font-semibold text-fg">{group.label}</h2>
          <ul className="ws-stagger divide-y divide-line">
            {group.items.map((n) => (
              <li key={n.id} className="group flex items-start transition-colors lg:hover:bg-surface-2/60">
                <button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3.5 py-4 text-left active:opacity-60 lg:pl-3">
                  <NoticeText notice={n} when={new Date(n.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} />
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(n.id, e)}
                  className="-mr-2 mt-7 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-opacity hover:text-bad focus-visible:opacity-100 lg:mr-1 lg:opacity-0 lg:group-hover:opacity-100"
                  aria-label={`Delete notification: ${n.title}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {total > notifications.length && size < MOST && (
        <button type="button" onClick={() => setSize(MOST)} disabled={refreshing} className="ws-btn-secondary w-full">Show older ones</button>
      )}
    </div>
  );
}
