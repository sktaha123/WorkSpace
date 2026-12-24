import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useIsPhone } from '../hooks/useIsPhone';
import useLive from '../hooks/useLive';
import API from '../services/api';
import {
  Bell, Clock, CheckCircle2, AlertCircle, UserPlus, Mail,
  ShieldCheck, FileText, Check, ArrowRight, Search, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';

// Soft audio chime generated via Web Audio API (no external file needed)
const playNotificationSound = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Silently ignore if audio context blocked by browser policy
  }
};

const getNotificationIcon = (type) => {
  switch (type) {
    case 'TASK_ASSIGNED':
    case 'SUBTASK_ASSIGNED':
      return <FileText className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'TASK_COMPLETED':
    case 'PROJECT_COMPLETED':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'TASK_DUE':
    case 'TASK_LATE':
      return <Clock className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'TASK_REVIEW':
      return <Search className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'TASK_COMMENT_ADDED':
      return <MessageSquare className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'COMPANY_VERIFICATION_APPROVED':
      return <ShieldCheck className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'COMPANY_VERIFICATION_REJECTED':
      return <AlertCircle className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'COMPANY_INVITATION':
    case 'INVITATION_ACCEPTED':
    case 'INVITATION_REJECTED':
      return <Mail className="h-4 w-4 shrink-0 text-fg-3" />;
    case 'EMPLOYEE_ADDED':
    case 'ROLE_CHANGED':
      return <UserPlus className="h-4 w-4 shrink-0 text-fg-3" />;
    default:
      return <Bell className="h-4 w-4 shrink-0 text-fg-3" />;
  }
};

export default function NotificationCenter() {
  const { user, activeCompany, switchCompany, companies } = useAuth();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await API.get('/notifications?limit=15');
      if (res.data.success) {
        const notifs = res.data.notifications || [];
        const count = res.data.unreadCount || 0;
        setNotifications(notifs);
        setUnreadCount(count);
        // Emit count to Sidebar badge
        window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: count } }));
      }
    } catch (err) {
      console.error('Fetch notifications error:', err);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 20000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useLive(fetchNotifications, ['notifications']);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMarkAsRead = async (notification) => {
    try {
      await API.patch(`/notifications/${notification.id}/read`);
      setNotifications(prev => prev.map(n => n.id === notification.id ? { ...n, is_read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));

      // Auto-switch company if notification belongs to a different company
      if (notification.company_id && notification.company_id !== activeCompany?.id) {
        const targetMembership = companies.find(c => c.companies?.id === notification.company_id);
        if (targetMembership?.companies) {
           switchCompany(targetMembership.companies);
        }
      }

      if (notification.link) {
        setIsOpen(false);
        navigate(notification.link);
      }
    } catch (err) {
      console.error('Mark read error:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await API.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: 0 } }));
      toast.success('All marked as read.');
    } catch {
      toast.error('Failed to mark all as read.');
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => (isPhone ? navigate('/notifications') : setIsOpen((v) => !v))}
        onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); }}
        className="relative flex h-12 w-10 items-center justify-center rounded-lg text-fg-2 transition-colors hover:text-fg lg:h-9 lg:w-9 lg:hover:bg-surface-2"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={isOpen}
        title="Notifications"
      >
        <Bell className="h-5 w-5 lg:h-4 lg:w-4" />
        {unreadCount > 0 && <span className="absolute right-2 top-3 lg:right-1.5 lg:top-1.5 h-2 w-2 rounded-full bg-accent-text ring-2 ring-surface" />}
      </button>

      {isOpen && (
        <div
          onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); }}
          className="animate-slide-down absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-surface shadow-pop sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <p className="text-sm font-semibold text-fg">
              Notifications {unreadCount > 0 && <span className="font-normal text-fg-3">{unreadCount} unread</span>}
            </p>
            {unreadCount > 0 && (
              <button type="button" onClick={handleMarkAllRead} className="flex items-center gap-1 text-xs text-accent-text hover:underline">
                <Check className="h-3 w-3" /> Mark all read
              </button>
            )}
          </div>

          <div className="scrollbar-thin max-h-80 overflow-y-auto" data-lenis-prevent>
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-fg-3">Nothing yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => handleMarkAsRead(n)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60">
                      <span aria-hidden="true" className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? '' : 'bg-accent-text'}`} />
                      <span className="mt-0.5">{getNotificationIcon(n.type)}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${n.is_read ? 'text-fg-2' : 'font-semibold text-fg'}`}>{n.title}</span>
                        <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-fg-3">{n.message}</span>
                      </span>
                      <span className="shrink-0 text-2xs font-mono text-fg-3">{new Date(n.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setIsOpen(false); navigate('/notifications'); }}
            className="flex w-full items-center justify-center gap-1 border-t border-line py-2.5 text-sm text-fg-2 hover:bg-surface-2/60 hover:text-fg"
          >
            See all <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
