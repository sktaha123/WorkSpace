import Segmented from '../components/ui/Segmented';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useLive from '../hooks/useLive';
import API from '../services/api';
import {
  BarChart3, Bell, Check, Clock, Trash2, CheckCircle2,
  AlertCircle, Mail, UserPlus, FileText, ShieldCheck, Search, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { PageSkeleton } from '../components/SkeletonLoader';

const TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'UNREAD', label: 'Unread' },
  { id: 'TASKS', label: 'Tasks' },
  { id: 'VERIFICATION', label: 'Verifications' },
  { id: 'INVITES', label: 'Invitations' },
];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const navigate = useNavigate();
  const { activeCompany, companies, switchCompany } = useAuth();

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await API.get('/notifications?limit=50');
      if (res.data.success) {
        setNotifications(res.data.notifications || []);
      }
    } catch (err) {
      console.error('Fetch notifications error:', err);
      toast.error('Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);
  useLive(fetchNotifications, ['notifications']);

  const handleMarkAsRead = async (id, link, companyId) => {
    try {
      await API.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      if (link) {
        // The link is about one company, so open it there.
        const target = companyId !== activeCompany?.id && companies.find((c) => c.companies?.id === companyId)?.companies;
        if (target) switchCompany(target);
        const resolvedLink = link.startsWith('/') ? link : `/${link}`;
        navigate(resolvedLink);
      }
    } catch {
      toast.error('Failed to update notification.');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await API.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success('All marked as read.');
    } catch {
      toast.error('Failed to mark all as read.');
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await API.delete(`/notifications/${id}`);
      setNotifications(prev => prev.filter(n => n.id !== id));
      toast.success('Notification removed.');
    } catch {
      toast.error('Failed to delete notification.');
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'TASK_REPEAT_PAUSED':
      case 'TASK_SUGGESTED':
      case 'SUGGESTION_ACCEPTED':
      case 'SUGGESTION_DECLINED':
      case 'TASK_ASSIGNED':
      case 'SUBTASK_ASSIGNED':
        return <FileText className="h-4 w-4" />;
      case 'TASK_COMPLETED':
      case 'PROJECT_COMPLETED':
      case 'CUSTOMER_GOOD':
        return <CheckCircle2 className="h-4 w-4" />;
      case 'TASK_DUE':
      case 'TASK_LATE':
      case 'TASK_STUCK':
        return <Clock className="h-4 w-4" />;
      case 'DAY_SUMMARY':
      case 'WEEKLY_SUMMARY':
        return <BarChart3 className="h-4 w-4" />;
      case 'TASK_REVIEW':
        return <Search className="h-4 w-4" />;
      case 'TASK_COMMENT_ADDED':
        return <MessageSquare className="h-4 w-4" />;
      case 'COMPANY_VERIFICATION_APPROVED':
        return <ShieldCheck className="h-4 w-4" />;
      case 'CUSTOMER_WRONG':
      case 'COMPANY_VERIFICATION_REJECTED':
        return <AlertCircle className="h-4 w-4" />;
      case 'COMPANY_INVITATION':
      case 'INVITATION_ACCEPTED':
      case 'INVITATION_REJECTED':
        return <Mail className="h-4 w-4" />;
      case 'JOIN_REQUEST':
      case 'JOIN_ACCEPTED':
      case 'JOIN_DECLINED':
      case 'EMPLOYEE_ADDED':
      case 'ROLE_CHANGED':
        return <UserPlus className="h-4 w-4" />;
      default:
        return <Bell className="h-4 w-4" />;
    }
  };

  const filtered = notifications.filter(n => {
    if (activeTab === 'UNREAD') return !n.is_read;
    if (activeTab === 'TASKS') return ['TASK_ASSIGNED', 'TASK_REPEAT_PAUSED', 'TASK_COMPLETED', 'SUBTASK_ASSIGNED', 'TASK_COMMENT_ADDED', 'TASK_DUE', 'TASK_LATE', 'CUSTOMER_GOOD', 'CUSTOMER_WRONG'].includes(n.type);
    if (activeTab === 'VERIFICATION') return ['COMPANY_VERIFICATION_SUBMITTED', 'COMPANY_VERIFICATION_APPROVED', 'COMPANY_VERIFICATION_REJECTED'].includes(n.type);
    if (activeTab === 'INVITES') return ['COMPANY_INVITATION', 'INVITATION_ACCEPTED', 'INVITATION_REJECTED', 'JOIN_REQUEST', 'JOIN_ACCEPTED', 'JOIN_DECLINED'].includes(n.type);
    return true;
  });

  if (loading) {
    return <PageSkeleton width="max-w-3xl" />;
  }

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
                <button type="button" onClick={() => handleMarkAsRead(n.id, n.link, n.company_id)} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-3 text-left sm:pl-4">
                  <span aria-hidden="true" className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? '' : 'bg-accent-text'}`} />
                  <span className="mt-0.5 shrink-0 text-fg-3">{getNotificationIcon(n.type)}</span>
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
    </div>
  );
}
