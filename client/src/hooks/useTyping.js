import { useCallback, useEffect, useRef, useState } from 'react';

const REPEAT_MS = 2000; // while someone keeps typing, say so this often
const IDLE_MS = 3000;
const EXPIRE_MS = 5000; // a lost connection never says "stopped"

/**
 * Who is typing, in every conversation of the company, and telling the others that you are.
 *  - typing: { chatId: [names] }
 *  - type(text): call on every change of the message field. stop(): sent, or left the conversation.
 */
export default function useTyping(socket, chatId) {
  const [people, setPeople] = useState({}); // { chatId: { person: name } }
  const timers = useRef(new Map());
  const own = useRef({ chatId: null, at: 0, idle: null });

  const clear = useCallback((chat, person) => {
    const key = `${chat} ${person}`;
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    setPeople((prev) => {
      if (!prev[chat]?.[person]) return prev;
      const { [person]: _gone, ...rest } = prev[chat];
      return { ...prev, [chat]: rest };
    });
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const waiting = timers.current;
    const onTyping = ({ chatId: chat, userId, username }) => {
      const person = userId || username;
      const key = `${chat} ${person}`;
      clearTimeout(waiting.get(key));
      waiting.set(key, setTimeout(() => clear(chat, person), EXPIRE_MS));
      setPeople((prev) => (prev[chat]?.[person] ? prev : { ...prev, [chat]: { ...prev[chat], [person]: username } }));
    };
    const onStop = ({ chatId: chat, userId, username }) => clear(chat, userId || username);
    // Their message arrived, so they are done typing it.
    const onMessage = (m) => clear(m.chat_id, m.sender_id);
    socket.on('user_typing', onTyping);
    socket.on('user_stop_typing', onStop);
    socket.on('new_message', onMessage);
    return () => {
      socket.off('user_typing', onTyping);
      socket.off('user_stop_typing', onStop);
      socket.off('new_message', onMessage);
      waiting.forEach(clearTimeout);
      waiting.clear();
    };
  }, [socket, clear]);

  const stop = useCallback(() => {
    const { chatId: chat, idle } = own.current;
    clearTimeout(idle);
    own.current = { chatId: null, at: 0, idle: null };
    if (chat) socket?.emit('stop_typing', { chatId: chat });
  }, [socket]);

  const type = (text) => {
    if (!socket || !chatId) return;
    if (!text.trim()) { stop(); return; }
    const now = Date.now();
    if (own.current.chatId !== chatId || now - own.current.at >= REPEAT_MS) {
      socket.volatile.emit('typing', { chatId });
      own.current = { ...own.current, chatId, at: now };
    }
    clearTimeout(own.current.idle);
    own.current.idle = setTimeout(stop, IDLE_MS);
  };

  // Leaving the conversation, or the page, ends it.
  useEffect(() => stop, [chatId, stop]);

  const typing = Object.fromEntries(Object.entries(people).map(([chat, names]) => [chat, Object.values(names)]));
  return { typing, type, stop };
}
