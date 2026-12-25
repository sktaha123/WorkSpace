import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';

const NONE = [];

/**
 * The pinned messages of a conversation, newest pin first. `pinnedIds` is a Set of their ids. setPin(id, on) pins or
 * unpins for everyone.
 */
export default function usePins(companyId, chatId, socket) {
  const [known, setKnown] = useState({}); // { chatId: pins }, so a conversation opened again shows them at once
  const base = `/companies/${companyId}/communication`;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!companyId || !chatId) return;
    const mine = (latest.current += 1);
    try {
      const { data } = await API.get(`${base}/chats/${chatId}/pins`);
      if (mine === latest.current) setKnown((all) => ({ ...all, [chatId]: data.pins || NONE }));
    } catch (err) { console.error('Could not load the pinned messages:', err); }
  }, [base, companyId, chatId]);
  useEffect(() => { reload(); }, [reload]);

  const pins = known[chatId] || NONE;
  const pinnedIds = useMemo(() => new Set(pins.map((m) => m.id)), [pins]);

  // Someone pinned or unpinned, or a pinned message was changed or deleted.
  useEffect(() => {
    if (!socket) return undefined;
    const onPins = ({ chatId: chat }) => { if (chat === chatId) reload(); };
    const onMessage = ({ id }) => { if (pinnedIds.has(id)) reload(); };
    socket.on('chat_pins', onPins);
    socket.on('message_changed', onMessage);
    socket.on('message_removed', onMessage);
    return () => {
      socket.off('chat_pins', onPins);
      socket.off('message_changed', onMessage);
      socket.off('message_removed', onMessage);
    };
  }, [socket, chatId, pinnedIds, reload]);

  const setPin = useCallback(async (id, on) => {
    const url = `${base}/messages/${id}/pin`;
    try {
      await (on ? API.put(url) : API.delete(url));
      toast.success(on ? 'Pinned to the top' : 'Unpinned');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Something went wrong. Try again.');
    }
    reload();
  }, [base, reload]);

  return { pins, pinnedIds, setPin, reload };
}
