import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// The chats this person muted: { chatId: until }. The server decides about alerts on phones; this is for the app's own
// sound and for showing it. Filled by context/LiveContext.jsx.
let mutes = {};
const listeners = new Set();
const change = (next) => { mutes = next; listeners.forEach((tell) => tell()); };
const subscribe = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };
const read = () => mutes;

export const setMutes = (all) => change(all || {});
export const setMute = (chatId, until) => change({ ...mutes, [chatId]: until });

/** Until when a chat is muted, or null. */
const untilOf = (all, chatId) => (all[chatId] && new Date(all[chatId]) > new Date() ? all[chatId] : null);
export const isMuted = (chatId) => Boolean(untilOf(mutes, chatId));

const LONGEST_TIMER = 2 ** 31 - 1;

/** muted(chatId) as above. Draws again when something changes, also when the time of one is over. */
export function useMuted() {
  const all = useSyncExternalStore(subscribe, read);
  const [, setOver] = useState(0);
  useEffect(() => {
    const left = Object.values(all).map((until) => new Date(until) - Date.now()).filter((ms) => ms > 0);
    if (!left.length) return undefined;
    const timer = setTimeout(() => setOver((n) => n + 1), Math.min(...left, LONGEST_TIMER - 1000) + 500);
    return () => clearTimeout(timer);
  });
  return useCallback((chatId) => untilOf(all, chatId), [all]);
}
