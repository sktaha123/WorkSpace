import Segmented from '../components/ui/Segmented';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import {
  Bell, Check, Trash2, CheckCircle2,
  AlertCircle, Mail, UserPlus, FileText, ShieldCheck, ArrowUpRight, Search, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

const TABS = [
  { id: 'ALL', label: 'All Notifications' },
  { id: 'UNREAD', label: 'Unread Only' },
  { id: 'TASKS', label: 'Tasks & Projects' },
  { id: 'VERIFICATION', label: 'Verifications' },
  { id: 'INVITES', label: 'Invitations' },
];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const navigate = useNavigate();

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

  const handleMarkAsRead = async (id, link) => {
    try {
      await API.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      if (link) {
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
      toast.success('All notifications marked as read.');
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
      case 'TASK_ASSIGNED':
      case 'SUBTASK_ASSIGNED':
        return <FileText className="w-5 h-5" />;
      case 'TASK_COMPLETED':
      case 'PROJECT_COMPLETED':
        return <CheckCircle2 className="w-5 h-5" />;
      case 'TASK_REVIEW':
        return <Search className="w-5 h-5" />;
      case 'TASK_COMMENT_ADDED':
        return <MessageSquare className="w-5 h-5" />;
      case 'COMPANY_VERIFICATION_APPROVED':
        return <ShieldCheck className="w-5 h-5" />;
      case 'COMPANY_VERIFICATION_REJECTED':
        return <AlertCircle className="w-5 h-5" />;
      case 'COMPANY_INVITATION':
      case 'INVITATION_ACCEPTED':
      case 'INVITATION_REJECTED':
        return <Mail className="w-5 h-5" />;
      case 'EMPLOYEE_ADDED':
      case 'ROLE_CHANGED':
        return <UserPlus className="w-5 h-5" />;
      default:
        return <Bell className="w-5 h-5" />;
    }
  };

  const getNotificationTheme = (type) => {
    switch (type) {
      case 'COMPANY_INVITATION':
      case 'INVITATION_ACCEPTED':
      case 'INVITATION_REJECTED':
        return { accent: 'bg-warn-soft text-warn border-warn/30', icon: 'bg-warn-soft text-warn border-warn/30' };
      case 'TASK_ASSIGNED':
      case 'SUBTASK_ASSIGNED':
        return { accent: 'bg-accent-soft text-accent-text border-accent/30', icon: 'bg-accent-soft text-accent-text border-accent/30' };
      case 'TASK_COMPLETED':
      case 'PROJECT_COMPLETED':
        return { accent: 'bg-ok-soft text-ok border-ok/30', icon: 'bg-ok-soft text-ok border-ok/30' };
      case 'TASK_REVIEW':
        return { accent: 'bg-surface-2 text-fg-2 border-line', icon: 'bg-surface-2 text-fg-2 border-line' };
      case 'TASK_COMMENT_ADDED':
        return { accent: 'bg-surface-2 text-fg-2 border-line', icon: 'bg-surface-2 text-fg-2 border-line' };
      case 'COMPANY_VERIFICATION_APPROVED':
      case 'COMPANY_VERIFICATION_SUBMITTED':
        return { accent: 'bg-ok-soft text-ok border-ok/30', icon: 'bg-ok-soft text-ok border-ok/30' };
      case 'COMPANY_VERIFICATION_REJECTED':
        return { accent: 'bg-bad-soft text-bad border-bad/30', icon: 'bg-bad-soft text-bad border-bad/30' };
      case 'EMPLOYEE_ADDED':
      case 'ROLE_CHANGED':
        return { accent: 'bg-surface-2 text-fg-2 border-line', icon: 'bg-surface-2 text-fg-2 border-line' };
      default:
        return { accent: 'bg-surface-2 text-fg-2 border-line', icon: 'bg-surface-2 text-fg-2 border-line' };
    }
  };

  const filtered = notifications.filter(n => {
    if (activeTab === 'UNREAD') return !n.is_read;
    if (activeTab === 'TASKS') return ['TASK_ASSIGNED', 'TASK_COMPLETED', 'SUBTASK_ASSIGNED', 'TASK_COMMENT_ADDED'].includes(n.type);
    if (activeTab === 'VERIFICATION') return ['COMPANY_VERIFICATION_SUBMITTED', 'COMPANY_VERIFICATION_APPROVED', 'COMPANY_VERIFICATION_REJECTED'].includes(n.type);
    if (activeTab === 'INVITES') return ['COMPANY_INVITATION', 'INVITATION_ACCEPTED', 'INVITATION_REJECTED'].includes(n.type);
    return true;
  });

  if (loading) {
    return <CardSkeleton count={4} />;
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Notifications"
        description="Tasks given to you, review results, invitations and company updates."
        actions={(
          <button onClick={handleMarkAllAsRead} className="ws-btn-secondary">
            <Check className="h-4 w-4" /> Mark all read
          </button>
        )}
      />

      <div className="overflow-x-auto">
        <Segmented label="Filter notifications" value={activeTab} onChange={setActiveTab} options={TABS.map((tab) => ({ value: tab.id, label: tab.label }))} />
      </div>

      {/* List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="ws-card p-12 text-center space-y-2">
            <Bell className="w-10 h-10 text-fg-3 mx-auto" />
            <p className="text-sm font-extrabold text-fg-2">No notifications found</p>
            <p className="text-xs text-fg-3 font-medium">You're all caught up for this filter category.</p>
          </div>
        ) : (
          filtered.map(n => {
            const theme = getNotificationTheme(n.type);
            return (
              <div
                key={n.id}
                onClick={() => handleMarkAsRead(n.id, n.link)}
                className={`p-4 rounded-2xl border transition cursor-pointer flex items-start gap-4 ${
                  !n.is_read
                    ? `${theme.accent} shadow-sm hover:translate-y-[-1px]`
                    : 'bg-surface border-line hover:bg-surface-2'
                }`}
              >
                <div className={`p-2.5 rounded-xl border shrink-0 mt-0.5 ${theme.icon}`}>
                  {getNotificationIcon(n.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-extrabold truncate">{n.title}</p>
                    <span className="text-[10px] font-mono font-bold opacity-70 shrink-0">
                      {new Date(n.created_at).toLocaleDateString()} {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs font-medium mt-1 leading-relaxed opacity-80">{n.message}</p>

                  {n.link && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold mt-2 hover:underline">
                      <span>View details</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <button
                  onClick={(e) => handleDelete(n.id, e)}
                  className="p-1.5 rounded-xl hover:bg-surface/40 text-current/70 hover:text-bad transition shrink-0"
                  title="Delete notification"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
