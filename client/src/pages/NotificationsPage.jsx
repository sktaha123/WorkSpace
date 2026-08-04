import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import {
  Bell, Check, Trash2, Filter, CheckCircle2,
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
        return { accent: 'bg-amber-100 text-amber-700 border-amber-200', icon: 'bg-amber-100 text-amber-700 border-amber-200/50' };
      case 'TASK_ASSIGNED':
      case 'SUBTASK_ASSIGNED':
        return { accent: 'bg-blue-100 text-blue-700 border-blue-200', icon: 'bg-blue-100 text-blue-700 border-blue-200/50' };
      case 'TASK_COMPLETED':
      case 'PROJECT_COMPLETED':
        return { accent: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: 'bg-emerald-100 text-emerald-700 border-emerald-200/50' };
      case 'TASK_REVIEW':
        return { accent: 'bg-purple-100 text-purple-700 border-purple-200', icon: 'bg-purple-100 text-purple-700 border-purple-200/50' };
      case 'TASK_COMMENT_ADDED':
        return { accent: 'bg-pink-100 text-pink-700 border-pink-200', icon: 'bg-pink-100 text-pink-700 border-pink-200/50' };
      case 'COMPANY_VERIFICATION_APPROVED':
      case 'COMPANY_VERIFICATION_SUBMITTED':
        return { accent: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: 'bg-emerald-100 text-emerald-700 border-emerald-200/50' };
      case 'COMPANY_VERIFICATION_REJECTED':
        return { accent: 'bg-red-100 text-red-700 border-red-200', icon: 'bg-red-100 text-red-700 border-red-200/50' };
      case 'EMPLOYEE_ADDED':
      case 'ROLE_CHANGED':
        return { accent: 'bg-indigo-100 text-indigo-700 border-indigo-200', icon: 'bg-indigo-100 text-indigo-700 border-indigo-200/50' };
      default:
        return { accent: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'bg-slate-100 text-slate-700 border-slate-200/50' };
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
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Bell className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Notification Center</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Real-time updates across workspace invitations, task assignments, company verifications & system events
          </p>
        </div>

        <button
          onClick={handleMarkAllAsRead}
          className="px-4 py-2.5 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold text-xs flex items-center gap-2 shadow-xs transition shrink-0"
        >
          <Check className="w-4 h-4 text-[#3f6212]" />
          <span>Mark All Read</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="ws-card p-12 text-center space-y-2">
            <Bell className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-extrabold text-slate-700">No notifications found</p>
            <p className="text-xs text-slate-400 font-medium">You're all caught up for this filter category.</p>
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
                    : 'bg-white border-slate-200/80 hover:bg-slate-50'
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
                  className="p-1.5 rounded-xl hover:bg-white/40 text-current/70 hover:text-red-600 transition shrink-0"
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
