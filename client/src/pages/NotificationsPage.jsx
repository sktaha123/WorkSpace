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
import NoticeIcon, { PEOPLE_NOTICES, TASK_NOTICES } from '../components/noticeIcons';
import API from '../services/api';
import { Check, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageSkeleton } from '../components/SkeletonLoader';

const PAGE = 50;
const MOST = 100; // the server sends no more at once

const TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'UNREAD', label: 'Unread' },
  { id: 'TASKS', label: 'Tasks' },
  { id: 'PEOPLE', label: 'People' },
];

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
      announceChange('notifications');
    } catch {
      toast.error('Could not delete that. Try again.');
    }
  };

  const filtered = notifications.filter((n) => {
    if (activeTab === 'UNREAD') return !n.is_read;
    if (activeTab === 'TASKS') return TASK_NOTICES.has(n.type);
    if (activeTab === 'PEOPLE') return PEOPLE_NOTICES.has(n.type);
    return true;
  });

  if (loading) {
    return <PageSkeleton width="max-w-3xl" />;
  }
  if (failed) return <LoadFailed onRetry={reload} />;

  const unread = notifications.filter((n) => !n.is_read).length;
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

      <div className="overflow-x-auto">
        <Segmented label="Filter notifications" value={activeTab} onChange={setActiveTab} options={TABS.map((tab) => ({ value: tab.id, label: tab.label }))} />
      </div>

      {groups.length === 0 && (
        <EmptyState scene="inbox" title="Nothing here" description={activeTab === 'ALL' ? 'New notifications will appear here.' : 'Nothing matches this filter.'} />
      )}

      {groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h2 className="px-1 pb-2 text-xs font-medium text-fg-3">{group.label}</h2>
          <ul className="ws-section ws-stagger divide-y divide-line overflow-hidden">
            {group.items.map((n) => (
              <li key={n.id} className="group flex items-start gap-1 pr-2 transition-colors hover:bg-surface-2/60">
                <button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-3 text-left sm:pl-4">
                  <span aria-hidden="true" className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? '' : 'bg-accent-text'}`} />
                  <span className="mt-0.5 shrink-0 text-fg-3"><NoticeIcon type={n.type} /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.is_read ? 'text-fg-2' : 'font-semibold text-fg'}`}>
                      {!n.is_read && <span className="sr-only">Unread: </span>}{n.title}
                    </span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-fg-3">{n.message}</span>
                  </span>
                  <span className="shrink-0 text-xs font-mono text-fg-3">{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(n.id, e)}
                  className="mt-2.5 rounded-lg p-1.5 text-fg-3 transition-opacity hover:bg-bad-soft hover:text-bad focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={`Delete notification: ${n.title}`}
                >
                  <Trash2 className="h-4 w-4" />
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
