import Avatar from '../components/ui/Avatar';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Send, Hash, Smile, ChevronLeft, CheckCheck, Check } from 'lucide-react';
import { openSocket } from '../services/socket';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { useIsPhone } from '../hooks/useIsPhone';
import useLive, { announceChange } from '../hooks/useLive';
import ConversationList from '../components/chat/ConversationList';

const EMOJI_OPTIONS = ['👍', '❤️', '🎉', '🔥', '🚀', '😂'];

/* ─── Helpers ──────────────────────────────────────────────────── */
function formatDateSeparator(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function getMsgTime(msg) {
  const ts = msg.created_at || msg.createdAt;
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getSenderId(msg) {
  return msg.senderId || msg.sender_id;
}

function groupMessagesByDate(messages) {
  const groups = [];
  let currentDate = null;
  messages.forEach((msg) => {
    const raw = msg.createdAt || msg.created_at;
    const msgDate = raw ? new Date(raw).toDateString() : 'Unknown';
    if (msgDate !== currentDate) {
      currentDate = msgDate;
      groups.push({ type: 'date', dateLabel: formatDateSeparator(raw), id: `date-${msgDate}-${msg.id}` });
    }
    groups.push({ type: 'message', data: msg, id: msg.id });
  });
  return groups;
}

/* ─── Who is typing ───────────────────────────────────────────── */
function TypingBubble({ names }) {
  if (!names.length) return null;
  return (
    <p className="flex items-center gap-1 text-xs text-fg-3">
      {names.join(', ')} {names.length === 1 ? 'is' : 'are'} typing
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </p>
  );
}

/* ─── One message ─────────────────────────────────────────────── */
function MessageBubble({ msg, isMe, prevMsg, onReact, activeReactionId, setActiveReactionId }) {
  const sender = msg.sender || msg.profiles || {};
  const reactions = msg.reactions || [];
  const isSending = msg._optimistic === true;
  const grouped = Boolean(prevMsg) && getSenderId(prevMsg) === getSenderId(msg);
  const name = sender.name || 'Team member';

  return (
    <div className={`group msg-pop-in relative flex gap-3 px-4 hover:bg-surface-2/60 ${grouped ? 'py-0.5' : 'mt-3 py-1'}`}>
      <div className="w-8 shrink-0">
        {grouped
          ? <span className="block pt-0.5 text-right text-2xs font-mono text-fg-3 opacity-0 group-hover:opacity-100">{getMsgTime(msg)}</span>
          : <Avatar name={name} src={sender.avatar_url} size="sm" />}
      </div>

      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-fg">{isMe ? 'You' : name}</span>
            <span className="text-2xs font-mono text-fg-3">{getMsgTime(msg)}</span>
          </p>
        )}
        <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-2 ${isSending ? 'msg-sending' : ''}`}>
          {msg.content}
          {msg._failed && <span className="ml-2 text-xs text-bad">Not sent</span>}
          {isMe && !msg._failed && (isSending
            ? <Check className="ml-1.5 inline h-3 w-3 text-fg-3" aria-label="Sending" />
            : <CheckCheck className="ml-1.5 inline h-3 w-3 text-fg-3" aria-label="Sent" />)}
        </p>

        {reactions.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {reactions.map((r, i) => (
              <button key={i} type="button" onClick={() => onReact(msg.id, r.emoji)} className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-2xs text-fg-2 hover:border-line-strong">
                {r.emoji} {r.count > 1 && <span>{r.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setActiveReactionId(activeReactionId === msg.id ? null : msg.id); }}
        className="absolute right-3 top-0 rounded-md border border-line bg-surface p-1 text-fg-3 opacity-0 shadow-pop transition-opacity hover:text-fg focus-visible:opacity-100 group-hover:opacity-100"
        aria-label="Add a reaction"
      >
        <Smile className="h-3.5 w-3.5" />
      </button>

      {activeReactionId === msg.id && (
        <div onClick={(e) => e.stopPropagation()} className="animate-pop-in absolute right-3 top-7 z-30 flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 shadow-pop">
          {EMOJI_OPTIONS.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onReact(msg.id, emoji)} className="rounded-md p-1.5 text-base hover:bg-surface-2">
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Main Component ──────────────────────────────────────────── */
export default function RealtimeChat() {
  const { activeCompany, user } = useAuth();
  const isPhone = useIsPhone();
  // Phones: the open conversation is part of the address, so the phone's back button returns to the list.
  const [params, setParams] = useSearchParams();
  const openId = params.get('chat');
  const [chats, setChats] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [listState, setListState] = useState('loading'); // 'loading' | 'ready' | 'failed'
  const [chosenChat, setChosenChat] = useState(null); // desktop
  const activeChat = isPhone ? chats.find((c) => c.id === openId) || null : chosenChat;
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [activeReactionId, setActiveReactionId] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const socketRef = useRef(null);

  const activeId = activeChat?.id;
  const shownId = useRef(null);
  useEffect(() => { shownId.current = activeId; }, [activeId]);

  /* ── Socket init ── */
  useEffect(() => {
    const { socket: socketClient, close } = openSocket();
    setSocket(socketClient);
    socketRef.current = socketClient;
    return close;
  }, []);

  // Join rooms now, and again after every reconnect (rooms are lost on disconnect).
  useEffect(() => {
    if (!socket || !user || !activeCompany) return undefined;
    const join = () => {
      socket.emit('user_online', { companyId: activeCompany.id });
      if (activeId) socket.emit('join_chat', activeId);
    };
    join();
    socket.on('connect', join);
    return () => socket.off('connect', join);
  }, [socket, user, activeCompany, activeId]);

  /* ── Scroll to bottom ── */
  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  const openChat = useCallback((chat) => {
    if (isPhone) setParams({ chat: chat.id });
    else setChosenChat(chat);
  }, [isPhone, setParams]);
  // Back to the list. Opened from a link, there is no list behind it to go back to.
  const closeChat = () => { if (window.history.state?.idx > 0) window.history.back(); else setParams({}, { replace: true }); };

  /* ── Fetch chats ── */
  const fetchChatsAndMembers = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [chatRes, compRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}/communication/chats`),
        API.get(`/companies/${activeCompany.id}`),
      ]);
      const list = chatRes.data.chats || [];
      const reading = document.hidden ? null : shownId.current;
      setChats(list.map((c) => (c.id === reading ? { ...c, unread: 0 } : c)));
      setChosenChat((current) => current || list[0] || null);
      setTeamMembers(compRes.data.company?.company_members || []);
      setListState('ready');
    } catch (err) {
      console.error(err);
      setListState((state) => (state === 'ready' ? state : 'failed'));
    }
  }, [activeCompany]);

  useEffect(() => { fetchChatsAndMembers(); }, [fetchChatsAndMembers]);

  // Opening a conversation reads it, and so does a message that arrives while it is open and visible.
  const markRead = useCallback(async (chatId) => {
    setChats((prev) => prev.map((c) => (c.id === chatId && c.unread ? { ...c, unread: 0 } : c)));
    try {
      await API.post(`/companies/${activeCompany.id}/communication/chats/${chatId}/read`);
      announceChange('chat');
    } catch (err) { console.error(err); }
  }, [activeCompany]);

  /* ── Fetch messages ── */
  const fetchMessages = useCallback(async (chatId) => {
    if (!activeCompany || !chatId) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/communication/chats/${chatId}/messages`);
      // A slow answer for a conversation that is no longer open is dropped.
      if (res.data.success && chatId === shownId.current) { setMessages(res.data.messages || []); scrollToBottom(false); }
    } catch (err) { console.error(err); }
  }, [activeCompany, scrollToBottom]);

  // Nothing from the last conversation carries over.
  useEffect(() => {
    setTypingUsers(new Set());
    setMessages([]);
    if (!activeId) return;
    fetchMessages(activeId);
    socketRef.current?.emit('join_chat', activeId);
    markRead(activeId);
  }, [activeId, fetchMessages, markRead]);

  // Messages that arrived while the app was in the background are read on return.
  const waiting = activeChat?.unread > 0;
  useEffect(() => {
    if (!activeId || !waiting) return undefined;
    const onReturn = () => { if (!document.hidden) markRead(activeId); };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [activeId, waiting, markRead]);

  // Messages sent while the connection was down are fetched when it returns.
  useEffect(() => {
    if (!socket) return undefined;
    const catchUp = () => { if (activeChat) fetchMessages(activeChat.id); fetchChatsAndMembers(); };
    socket.io.on('reconnect', catchUp);
    return () => socket.io.off('reconnect', catchUp);
  }, [socket, activeChat, fetchMessages, fetchChatsAndMembers]);

  // The same after coming back to the app, or when data kept on the phone was shown first.
  useLive(() => { fetchChatsAndMembers(); if (activeId) fetchMessages(activeId); }, ['messages']);

  /* ── Socket events ── */
  useEffect(() => {
    if (!socket) return;

    const handleNewMsg = (msg) => {
      const chatId = msg.chat_id || msg.chatId;
      const mine = getSenderId(msg) === user?.id;
      const open = chatId === activeChat?.id;
      const seen = open && !document.hidden;
      setChats(prev => prev.map(c => (c.id === chatId
        ? { ...c, last_message: msg, unread: mine || seen ? c.unread || 0 : (c.unread || 0) + 1 }
        : c)));
      if (!open) {
        // A conversation that is new to us is not in the list yet.
        if (!chats.some(c => c.id === chatId)) fetchChatsAndMembers();
        return;
      }
      if (seen && !mine) markRead(chatId);
      setMessages(prev => {
        if (prev.some(m => m.id === msg.id)) return prev;
        const idx = prev.findIndex(m => m._optimistic && m.content === msg.content);
        if (idx !== -1) { const next = [...prev]; next[idx] = msg; return next; }
        return [...prev, msg];
      });
      scrollToBottom(true);
    };

    const handleTyping = ({ chatId, username }) => {
      // The server never echoes your own typing back, so no name check is needed.
      if (activeChat && chatId === activeChat.id) {
        setTypingUsers(prev => new Set(prev).add(username));
      }
    };
    const handleStopTyping = ({ chatId, username }) => {
      if (activeChat && chatId === activeChat.id) {
        setTypingUsers(prev => { const s = new Set(prev); s.delete(username); return s; });
      }
    };
    const handlePresence = ({ onlineUserIds: ids }) => setOnlineUserIds(new Set(ids || []));
    const handleReaction = ({ messageId, reactions }) => setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions } : m));

    socket.on('new_message', handleNewMsg);
    socket.on('user_typing', handleTyping);
    socket.on('user_stop_typing', handleStopTyping);
    socket.on('presence_update', handlePresence);
    socket.on('message_reaction_updated', handleReaction);

    return () => {
      socket.off('new_message', handleNewMsg);
      socket.off('user_typing', handleTyping);
      socket.off('user_stop_typing', handleStopTyping);
      socket.off('presence_update', handlePresence);
      socket.off('message_reaction_updated', handleReaction);
    };
  }, [socket, activeChat, chats, user, scrollToBottom, fetchChatsAndMembers, markRead]);

  /* ── Typing ── */
  const handleInputChange = (e) => {
    setInputText(e.target.value);
    if (socket && activeChat) {
      socket.emit('typing', { chatId: activeChat.id, username: user?.name || user?.username });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stop_typing', { chatId: activeChat.id, username: user?.name || user?.username });
      }, 2000);
    }
  };

  /* ── OPTIMISTIC SEND ── */
  const handleSendMessage = async (e) => {
    e?.preventDefault();
    const text = inputText.trim();
    if (!text || !activeChat) return;

    setInputText('');
    inputRef.current?.focus();
    socket?.emit('stop_typing', { chatId: activeChat.id, username: user?.name || user?.username });

    const optimisticId = `opt-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId,
      _optimisticId: optimisticId,
      _optimistic: true,
      content: text,
      senderId: user?.id,
      sender_id: user?.id,
      sender: { name: user?.name, avatar_url: user?.avatar_url },
      created_at: new Date().toISOString(),
      reactions: [],
    };
    setMessages(prev => [...prev, optimisticMsg]);
    scrollToBottom(true);

    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/chats/${activeChat.id}/messages`, { content: text });
      if (res.data.success && res.data.message) {
        const sent = res.data.message;
        // The live copy may have arrived first.
        setMessages(prev => (prev.some(m => m.id === sent.id)
          ? prev.filter(m => m._optimisticId !== optimisticId)
          : prev.map(m => m._optimisticId === optimisticId ? sent : m)));
        setChats(prev => prev.map(c => (c.id === activeChat.id ? { ...c, last_message: sent } : c)));
      }
    } catch {
      setMessages(prev => prev.map(m => m._optimisticId === optimisticId ? { ...m, _failed: true, _optimistic: false } : m));
      toast.error('Failed to send message');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }
  };

  /* ── DM ── */
  const handleOpenDM = async (memberUserId, memberName) => {
    if (memberUserId === user?.id) return;
    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/dm`, { targetUserId: memberUserId });
      if (res.data.success && res.data.chat) {
        const dmChat = { last_message: null, unread: 0, ...res.data.chat, name: memberName };
        setChats(prev => prev.some(c => c.id === dmChat.id) ? prev : [...prev, dmChat]);
        openChat(dmChat);
      }
    } catch { toast.error('Could not start direct message.'); }
  };

  /* ── Reaction ── */
  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/messages/${messageId}/reactions`, { emoji });
      if (res.data.success) { setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions: res.data.reactions } : m)); setActiveReactionId(null); }
    } catch { console.error('Reaction error'); }
  };

  const channelChats = chats.filter(c => c.type !== 'DIRECT');
  const dmChats = chats.filter(c => c.type === 'DIRECT');
  const groupedItems = groupMessagesByDate(messages);
  const typingArray = Array.from(typingUsers);
  const onlineCount = teamMembers.filter(m => onlineUserIds.has(m.user_id)).length;

  const conversation = (active) => `relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${active ? 'bg-surface-2 font-medium text-fg' : 'text-fg-2 hover:bg-surface-2/60 hover:text-fg'}`;
  const mark = <span aria-hidden="true" className="absolute bottom-1.5 left-0 top-1.5 w-0.5 bg-accent-text" />;
  const isDirect = activeChat?.type === 'DIRECT';

  /* ─── RENDER ─────────────────────────────────────────────────── */
  return (
    <div className="relative flex h-full overflow-hidden" onClick={() => setActiveReactionId(null)}>
      {isPhone && !activeChat && (
        <ConversationList
          state={listState}
          chats={chats}
          members={teamMembers.filter((m) => m.user_id !== user?.id)}
          me={user?.id}
          online={onlineUserIds}
          onOpen={openChat}
          onOpenPerson={handleOpenDM}
          onRetry={() => { setListState('loading'); fetchChatsAndMembers(); }}
        />
      )}

      {!isPhone && <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-surface" aria-label="Conversations">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
          <div>
            <p className="text-sm font-semibold text-fg">Conversations</p>
            <p className="text-2xs text-fg-3">{onlineCount} online now</p>
          </div>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto p-2" data-lenis-prevent>
          {channelChats.length > 0 && (
            <>
              <p className="px-2.5 pb-1 pt-1 text-2xs text-fg-3">Channels</p>
              {channelChats.map((c) => (
                <button key={c.id} type="button" onClick={() => openChat(c)} className={conversation(activeChat?.id === c.id)}>
                  {activeChat?.id === c.id && mark}
                  <Hash className="h-4 w-4 shrink-0 text-fg-3" />
                  <span className={`min-w-0 flex-1 truncate ${c.unread > 0 ? 'font-semibold text-fg' : ''}`}>{c.name || 'general'}</span>
                  {c.unread > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-accent-text" aria-label="New messages" />}
                </button>
              ))}
            </>
          )}

          <p className="px-2.5 pb-1 pt-3 text-2xs text-fg-3">People</p>
          {teamMembers.filter((m) => m.user_id !== user?.id).map((m) => {
            const prof = m.profiles || {};
            const isOnline = onlineUserIds.has(m.user_id);
            const dmChat = dmChats.find((c) => c.recipient_user_id === m.user_id);
            const active = Boolean(dmChat) && activeChat?.id === dmChat.id;
            return (
              <button key={m.user_id} type="button" onClick={() => handleOpenDM(m.user_id, prof.name || 'Member')} className={conversation(active)}>
                {active && mark}
                <span className="relative shrink-0">
                  <Avatar name={prof.name} src={prof.avatar_url} size="xs" />
                  {isOnline && <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-ok ring-2 ring-surface" title="Online" />}
                </span>
                <span className={`min-w-0 flex-1 truncate ${dmChat?.unread > 0 ? 'font-semibold text-fg' : ''}`}>{prof.name || 'Team member'}</span>
                {dmChat?.unread > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-accent-text" aria-label="New messages" />}
              </button>
            );
          })}
        </div>
      </aside>}

      {/* Thread */}
      {(!isPhone || activeChat) && <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line bg-surface px-4">
          <button type="button" onClick={closeChat} className="-ml-3 flex h-12 w-10 items-center justify-center text-fg active:opacity-50 lg:hidden" aria-label="Back to conversations">
            <ChevronLeft className="h-6 w-6" />
          </button>
          {activeChat && !isDirect && <Hash className="h-4 w-4 text-fg-3" />}
          {activeChat && isDirect && <Avatar name={activeChat.name} size="xs" />}
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold leading-tight text-fg">{activeChat?.name || 'Chat'}</h1>
            <p className="text-2xs leading-tight text-fg-3">{!activeChat ? 'Choose a conversation' : isDirect ? 'Only the two of you' : 'Channel'}</p>
          </div>
        </header>

        <div data-lenis-prevent className="scrollbar-thin flex-1 overflow-y-auto py-3">
          {groupedItems.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <p className="text-sm font-semibold text-fg">{activeChat ? 'No messages yet' : 'No conversation open'}</p>
              <p className="mt-1 text-sm text-fg-3">{activeChat ? 'Write the first one below.' : 'Choose a channel or a person.'}</p>
            </div>
          )}

          {groupedItems.map((item, idx) => {
            if (item.type === 'date') {
              return (
                <div key={item.id} className="my-3 flex items-center gap-3 px-4">
                  <span className="text-2xs font-medium text-fg-3">{item.dateLabel}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              );
            }
            const msg = item.data;
            const prevItem = groupedItems[idx - 1];
            return (
              <MessageBubble
                key={item.id}
                msg={msg}
                isMe={getSenderId(msg) === user?.id}
                prevMsg={prevItem?.type === 'message' ? prevItem.data : null}
                onReact={handleToggleReaction}
                activeReactionId={activeReactionId}
                setActiveReactionId={setActiveReactionId}
              />
            );
          })}

          <div ref={messagesEndRef} className="h-2" />
        </div>

        <div className="h-5 shrink-0 px-5" aria-live="polite">
          <TypingBubble names={typingArray} />
        </div>

        <form onSubmit={handleSendMessage} className="shrink-0 px-3 pb-3 sm:px-4 sm:pb-4">
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-1.5 transition-colors focus-within:border-line-strong">
            <textarea
              ref={inputRef}
              rows={1}
              aria-label="Message"
              value={inputText}
              disabled={!activeChat}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={activeChat ? `Message ${isDirect ? activeChat.name || 'member' : `#${activeChat.name || 'chat'}`}` : 'Choose a conversation first'}
              className="scrollbar-thin max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none focus-visible:outline-none"
            />
            <button type="submit" aria-label="Send message" disabled={!inputText.trim() || !activeChat} className="ws-btn-primary !h-9 !w-9 shrink-0 !p-0">
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 hidden px-1 text-2xs text-fg-3 sm:block">Enter sends. Shift and Enter starts a new line.</p>
        </form>
      </section>}
    </div>
  );
}
