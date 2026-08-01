import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Bell, CheckCircle2, AlertCircle, UserPlus, Clock, Mail,
  ShieldCheck, FileText, Check, Trash2, ArrowRight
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
      return <FileText className="w-4 h-4 text-blue-600 shrink-0" />;
    case 'TASK_COMPLETED':
    case 'PROJECT_COMPLETED':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'COMPANY_VERIFICATION_APPROVED':
      return <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'COMPANY_VERIFICATION_REJECTED':
      return <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />;
    case 'COMPANY_INVITATION':
    case 'INVITATION_ACCEPTED':
    case 'INVITATION_REJECTED':
      return <Mail className="w-4 h-4 text-amber-600 shrink-0" />;
    case 'EMPLOYEE_ADDED':
    case 'ROLE_CHANGED':
      return <UserPlus className="w-4 h-4 text-purple-600 shrink-0" />;
    default:
      return <Bell className="w-4 h-4 text-slate-600 shrink-0" />;
  }
};

export default function NotificationCenter() {
  const { user, activeCompany } = useAuth();
  const navigate = useNavigate();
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

  const handleMarkAsRead = async (id, link) => {
    try {
      await API.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
      if (link) {
        setIsOpen(false);
        navigate(link);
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
      toast.success('All notifications marked as read.');
    } catch {
      toast.error('Failed to mark all as read.');
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setIsOpen(v => !v)}
        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 text-slate-700 transition relative"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#a3e635] ring-2 ring-white animate-pulse" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white rounded-2xl p-4 shadow-2xl border border-slate-200/80 z-50 animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold text-[#3f6212] bg-[#a3e635]/20 px-2 py-0.5 rounded-full">
                  {unreadCount} New
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-[11px] font-bold text-[#3f6212] hover:underline flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-80 overflow-y-auto space-y-2 scrollbar-thin pr-1">
            {notifications.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <Bell className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-500">No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleMarkAsRead(n.id, n.link)}
                  className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    !n.is_read
                      ? 'bg-[#a3e635]/10 border-[#a3e635]/30 hover:bg-[#a3e635]/20'
                      : 'bg-slate-50/80 border-slate-100 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-white shadow-2xs border border-slate-200/60 shrink-0 mt-0.5">
                    {getNotificationIcon(n.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-extrabold truncate ${!n.is_read ? 'text-slate-900' : 'text-slate-700'}`}>
                      {n.title}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 font-medium leading-relaxed">
                      {n.message}
                    </p>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1">
                      {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {!n.is_read && (
                    <span className="w-2 h-2 rounded-full bg-[#3f6212] shrink-0 mt-1.5" />
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-100 mt-3 text-center">
            <button
              onClick={() => { setIsOpen(false); navigate('/notifications'); }}
              className="text-xs font-extrabold text-slate-700 hover:text-slate-900 flex items-center justify-center gap-1 w-full py-1.5 rounded-xl hover:bg-slate-100 transition"
            >
              <span>View All Notification History</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
