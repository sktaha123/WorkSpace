import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { announceChange } from '../hooks/useLive';
import useLoad from '../hooks/useLoad';
import useSwitchCompany from '../hooks/useSwitchCompany';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import NoticeRow from '../components/NoticeRow';
import { CATEGORIES } from '../utils/noticeKinds';
import { PageSkeleton } from '../components/SkeletonLoader';
import SwipeRow from '../components/phone/SwipeRow';

const PAGE = 50;
const MOST = 100; // the server sends no more at once

const midnight = () => new Date().setHours(0, 0, 0, 0);
const spanOf = (value) => {
  const days = Math.ceil((midnight() - new Date(value)) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return days <= 7 ? 'Last 7 days' : days <= 30 ? 'Last 30 days' : 'Older';
};

/** Newest first. Seeing the list is reading it; what was new keeps its dot until the page is left. */
export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [total, setTotal] = useState(0);
  const [size, setSize] = useState(PAGE);
  const [loadedFor, setLoadedFor] = useState('');
  const [failedFor, setFailedFor] = useState(null);
  const [params, setParams] = useSearchParams();
  const category = CATEGORIES.find((c) => c.value === params.get('show'));
  const show = category?.value || '';
  const [fresh, setFresh] = useState(() => new Set());
  const navigate = useNavigate();
  const { companies } = useAuth();
  const switchCompany = useSwitchCompany();

  const load = useCallback(async () => {
    const types = CATEGORIES.find((c) => c.value === show)?.types;
    setFailedFor(null);
    const { data } = await API.get(`/notifications?limit=${size}${types ? `&types=${types.join(',')}` : ''}`).catch((err) => {
      setFailedFor(show);
      throw err;
    });
    return () => {
      setLoadedFor(show);
      const all = data.notifications || [];
      setNotifications(all);
      setTotal(data.total || 0);
      const unread = all.filter((n) => !n.is_read).map((n) => n.id);
      if (unread.length) setFresh((before) => new Set([...before, ...unread]));
    };
  }, [size, show]);
  const { loading, failed, refreshing, reload } = useLoad(load, ['notifications']);

  const newest = notifications.find((n) => !n.is_read)?.id;
  useEffect(() => {
    if (!newest) return;
    API.patch('/notifications/read-all').then(() => announceChange('notifications'), (err) => console.error('Mark read error:', err));
  }, [newest]);

  // Stays in the address, so coming back from a task shows the same category.
  const choose = (value) => {
    setSize(PAGE);
    setParams(value ? { show: value } : {}, { replace: true });
  };

  const open = async (notice) => {
    if (!notice.link) return;
    // The link is about one company, so it opens there.
    const entered = await switchCompany(companies.find((c) => c.companies?.id === notice.company_id)?.companies);
    if (entered) navigate(notice.link.startsWith('/') ? notice.link : `/${notice.link}`);
  };

  const remove = async (id) => {
    try {
      await API.delete(`/notifications/${id}`);
      setNotifications((all) => all.filter((n) => n.id !== id));
      setTotal((count) => count - 1);
      announceChange('notifications');
    } catch {
      toast.error('Could not delete that. Try again.');
    }
  };

  if (loading) return <PageSkeleton width="max-w-2xl" />;
  if (failed) return <LoadFailed onRetry={reload} />;

  // A category just chosen starts with what is already here, until its own list arrives.
  const arrived = loadedFor === show;
  const groups = [];
  notifications.filter((n) => arrived || !category || category.types.includes(n.type)).forEach((n) => {
    const span = spanOf(n.created_at);
    if (groups.at(-1)?.span === span) groups.at(-1).items.push(n);
    else groups.push({ span, items: [n] });
  });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 py-4 sm:py-6">
      <h1 className="sr-only">Notifications</h1>
      <div role="group" aria-label="Show" className="flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
        {[{ value: '', label: 'All' }, ...CATEGORIES].map(({ value, label }) => (
          <button
            key={value} type="button" aria-pressed={show === value} onClick={() => choose(value)}
            className={`shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors min-h-10 lg:min-h-8 ${show === value ? 'bg-fg text-canvas' : 'bg-surface-3 text-fg-2 hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!arrived && failedFor === show && <LoadFailed onRetry={reload} />}
      {arrived && !groups.length && (
        <EmptyState scene="inbox" title={category ? `Nothing in ${category.label}` : 'Nothing here yet'} description={category ? 'New ones appear here.' : 'When someone gives you work or answers you, you see it here.'} />
      )}
      {groups.map(({ span, items }) => (
        <section key={span} aria-labelledby={`span-${span}`}>
          <h2 id={`span-${span}`} className="px-4 pb-1 text-base font-semibold text-fg">{span}</h2>
          <ul>
            {items.map((n) => (
              <SwipeRow key={n.id} action={{ label: 'Delete', run: () => remove(n.id) }} className="group relative flex items-center rounded-lg lg:hover:bg-surface-2/60">
                <NoticeRow notice={n} unread={fresh.has(n.id)} onOpen={() => open(n)} className="px-4 py-2.5" />
                {/* Phones swipe the row; this is for a mouse, a keyboard and a screen reader. */}
                <button
                  type="button" onClick={() => remove(n.id)} aria-label={`Delete: ${n.title}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center text-fg-3 hover:text-fg max-lg:sr-only max-lg:focus-visible:not-sr-only lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </SwipeRow>
            ))}
          </ul>
        </section>
      ))}
      {arrived && total > notifications.length && size < MOST && (
        <button type="button" onClick={() => setSize(MOST)} disabled={refreshing} className="w-full py-3 text-sm font-medium text-fg-2 hover:text-fg">Show older ones</button>
      )}
    </div>
  );
}
