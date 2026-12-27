import { useCallback, useEffect, useMemo, useState } from 'react';
import API from '../services/api';
import { openSocket } from '../services/socket';
import { useAuth } from './AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { alertsAreOn } from '../services/push';
import { playSound, readySound } from '../services/sound';
import { isMuted, setMute, setMutes } from '../services/chatMutes';
import { isMentioned } from '../utils/mentions';
import { readingChat } from '../services/chatMemory';
import { flush, startOutbox } from '../services/outbox';
import useLive, { announceChange } from '../hooks/useLive';
import { LiveContext } from './liveStore';

/**
 * Keeps the signed-in app current: hears from the server that something in the company changed and passes it to the
 * open screen (hooks/useLive.js). Coming back to the app, or back online, counts as "anything may have changed".
 */
export function LiveProvider({ children }) {
  const { user, activeCompany, refreshProfile } = useAuth();
  const { canReviewWork } = usePermissions();
  const companyId = activeCompany?.id;
  const userId = user?.id;
  const [inbox, setInbox] = useState(0);
  const [reviews, setReviews] = useState(0);
  const [chat, setChat] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    const { socket, close } = openSocket();
    let dropped = false;
    let missed = false; // changes while the app is in the background are fetched once, on return
    const changed = (area) => { if (document.hidden) missed = true; else announceChange(area); };

    socket.on('connect', () => {
      if (companyId) socket.emit('join_company', companyId);
      if (dropped) { changed(); flush(); }
      dropped = false;
    });
    socket.on('disconnect', () => { dropped = true; missed = true; });
    socket.on('company_changed', (event) => { if (event?.companyId === companyId) changed(event.area); });
    // While the app is hidden, a phone with alerts on sounds by itself.
    const sound = () => { if (!document.hidden || !alertsAreOn(userId)) playSound(); };
    socket.on('notification', (notification) => {
      // These change which companies there are, and those come with the profile.
      changed(['JOIN_ACCEPTED', 'COMPANY_CLOSED', 'COMPANY_OPENED'].includes(notification?.type) ? undefined : 'notifications');
      sound();
    });
    socket.on('new_message', (message) => {
      changed('chat');
      const reading = !document.hidden && readingChat() === message?.chat_id;
      if (message?.sender_id === userId || reading) return;
      if (!isMuted(message?.chat_id) || isMentioned(message, userId)) sound();
    });
    // Muted or not on another device of this person.
    socket.on('chat_muted', ({ chatId, until }) => setMute(chatId, until));

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (missed || Date.now() - hiddenAt > 30000) announceChange();
      missed = false;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); close(); };
  }, [userId, companyId]);

  useEffect(() => readySound(), []);
  // Messages written without a connection leave from any screen.
  useEffect(() => (userId ? startOutbox(userId) : undefined), [userId]);

  // Roles, department leadership and company details come with the profile.
  useLive(() => refreshProfile(), ['company', 'departments']);

  useEffect(() => {
    const onCounts = (e) => { if (typeof e.detail?.unread === 'number') setInbox(e.detail.unread); };
    window.addEventListener('ws:notification-counts', onCounts);
    return () => window.removeEventListener('ws:notification-counts', onCounts);
  }, []);

  const countReviews = useCallback(async () => {
    if (!companyId || !canReviewWork) return 0;
    const res = await API.get(`/companies/${companyId}/tasks/verifications/pending`);
    return (res.data.verifications || []).filter((t) => t.can_decide !== false).length;
  }, [companyId, canReviewWork]);

  useEffect(() => {
    let cancelled = false;
    setReviews(0);
    countReviews().then((count) => { if (!cancelled) setReviews(count); }).catch(() => {});
    return () => { cancelled = true; };
  }, [countReviews]);
  useLive(() => { countReviews().then(setReviews).catch(() => {}); }, ['tasks']);

  // Unread messages. The server answers null while its database cannot store what was read.
  const countChat = useCallback(async () => {
    if (!companyId) return 0;
    const res = await API.get(`/companies/${companyId}/communication/unread`);
    setMutes(res.data.muted);
    return res.data.unread || 0;
  }, [companyId]);
  useEffect(() => {
    let cancelled = false;
    setChat(0);
    countChat().then((count) => { if (!cancelled) setChat(count); }).catch(() => {});
    return () => { cancelled = true; };
  }, [countChat]);
  useLive(() => { countChat().then(setChat).catch(() => {}); }, ['chat']);

  const counts = useMemo(() => ({ inbox, reviews, chat }), [inbox, reviews, chat]);
  return <LiveContext.Provider value={counts}>{children}</LiveContext.Provider>;
}
