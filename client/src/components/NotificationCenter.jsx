import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useSwitchCompany from '../hooks/useSwitchCompany';
import NoticeIcon from './noticeIcons';
import { useIsPhone } from '../hooks/useIsPhone';
import useLive from '../hooks/useLive';
import API from '../services/api';
import { Check, ArrowRight } from 'lucide-react';
import { BellIcon } from './Icons';
import toast from 'react-hot-toast';

const EVERY_MS = 60000; // in case a live message was missed

export default function NotificationCenter() {
  const { companies } = useAuth();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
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
    const interval = setInterval(() => { if (!document.hidden) fetchNotifications(); }, EVERY_MS);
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

  // Opens at once; that it was read is saved meanwhile.
  const openNotice = async (notice) => {
    setIsOpen(false);
    if (!notice.is_read) {
      setNotifications((all) => all.map((n) => (n.id === notice.id ? { ...n, is_read: true } : n)));
      API.patch(`/notifications/${notice.id}/read`).then(fetchNotifications, (err) => console.error('Mark read error:', err));
    }
    const entered = await switchCompany(companies.find((c) => c.companies?.id === notice.company_id)?.companies);
    if (entered && notice.link) navigate(notice.link.startsWith('/') ? notice.link : `/${notice.link}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await API.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: 0 } }));
      toast.success('All marked as read');
    } catch {
      toast.error('Could not mark them as read. Try again.');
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
        <BellIcon className="h-5 w-5 lg:h-4 lg:w-4" />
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
                    <button type="button" onClick={() => openNotice(n)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60">
                      <span aria-hidden="true" className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? '' : 'bg-accent-text'}`} />
                      <span className="mt-0.5"><NoticeIcon type={n.type} /></span>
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
