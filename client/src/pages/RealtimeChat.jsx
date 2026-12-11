import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { MessageSquare, Send, Hash, User, Smile, Users, ArrowLeft, CheckCheck, Check } from 'lucide-react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';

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

/* ─── Typing Indicator Bubble ─────────────────────────────────── */
function TypingBubble({ names }) {
  if (!names.length) return null;
  return (
    <div className="flex items-end gap-2 px-4 py-1">
      <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0">
        {names[0]?.charAt(0)?.toUpperCase() || '?'}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] text-slate-400 font-semibold px-1">
          {names.join(', ')} {names.length === 1 ? 'is' : 'are'} typing
        </span>
        <div className="inline-flex items-center gap-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-2xl rounded-bl-sm shadow-xs">
          <span className="typing-dot" />
          <span className="typing-dot" />
          <span className="typing-dot" />
        </div>
      </div>
    </div>
  );
}

/* ─── Message Bubble ──────────────────────────────────────────── */
function MessageBubble({ msg, isMe, prevMsg, onReact, activeReactionId, setActiveReactionId }) {
  const sender = msg.sender || msg.profiles || {};
  const reactions = msg.reactions || [];
  const isSending = msg._optimistic === true;
  const prevSenderId = prevMsg ? getSenderId(prevMsg) : null;
  const isGrouped = prevMsg?.type !== 'date' && prevSenderId === getSenderId(msg);

  return (
    <div className={`flex items-end gap-2 px-3 sm:px-4 ${isMe ? 'flex-row-reverse' : ''} ${isGrouped ? 'mt-0.5' : 'mt-3'} group msg-pop-in`}>
      {/* Avatar */}
      <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full shrink-0 overflow-hidden ${isGrouped ? 'invisible' : ''} ${isMe ? 'bg-slate-900' : 'bg-white border border-slate-200 shadow-xs'} flex items-center justify-center`}>
        {sender.avatar_url ? (
          <img src={sender.avatar_url} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className={`text-[11px] font-black ${isMe ? 'text-white' : 'text-slate-700'}`}>
            {sender.name?.charAt(0)?.toUpperCase() || <User className="w-3.5 h-3.5" />}
          </span>
        )}
      </div>

      <div className={`flex flex-col max-w-[75%] sm:max-w-[60%] lg:max-w-[50%] ${isMe ? 'items-end' : 'items-start'}`}>
        {!isGrouped && !isMe && (
          <span className="text-[10px] font-bold text-slate-500 mb-1 px-1">{sender.name || 'Team Member'}</span>
        )}

        <div className="relative">
          <div className={`
            px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs transition-opacity
            ${isSending ? 'msg-sending' : ''}
            ${isMe
              ? 'bg-brand text-slate-950 font-medium rounded-2xl rounded-br-sm'
              : 'bg-white text-slate-900 border border-slate-200/80 rounded-2xl rounded-bl-sm'
            }
          `}>
            {msg.content}
            {msg._failed && <span className="ml-1 text-red-500 text-[10px]">⚠ Failed</span>}
          </div>

          {/* Reaction picker trigger */}
          <button
            onClick={(e) => { e.stopPropagation(); setActiveReactionId(activeReactionId === msg.id ? null : msg.id); }}
            className={`absolute opacity-0 group-hover:opacity-100 transition-opacity top-0 p-1 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 shadow-sm z-10
              ${isMe ? '-left-7' : '-right-7'}`}
          >
            <Smile className="w-3.5 h-3.5" />
          </button>

          {/* Emoji picker */}
          {activeReactionId === msg.id && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute z-30 bottom-full mb-1 bg-white border border-slate-200 rounded-2xl px-2 py-1.5 shadow-xl flex items-center gap-1 msg-pop-in
                ${isMe ? 'right-0' : 'left-0'}`}
            >
              {EMOJI_OPTIONS.map((emoji) => (
                <button key={emoji} onClick={() => onReact(msg.id, emoji)} className="p-1.5 hover:bg-slate-100 rounded-xl text-base transition-transform hover:scale-125">
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Reactions */}
        {reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1 px-1">
            {reactions.map((r, i) => (
              <button key={i} onClick={() => onReact(msg.id, r.emoji)} className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-xs flex items-center gap-1">
                {r.emoji} {r.count > 1 && <span>{r.count}</span>}
              </button>
            ))}
          </div>
        )}

        {/* Timestamp + delivery */}
        <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMe ? 'flex-row-reverse' : ''}`}>
          <span className="text-[10px] text-slate-400">{getMsgTime(msg)}</span>
          {isMe && (isSending ? <Check className="w-3 h-3 text-slate-300" /> : <CheckCheck className="w-3 h-3 text-[#65a30d]" />)}
        </div>
      </div>
    </div>
  );
}

/* ─── Main Component ──────────────────────────────────────────── */
export default function RealtimeChat() {
  const { activeCompany, user } = useAuth();
  const [chats, setChats] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [activeReactionId, setActiveReactionId] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const socketRef = useRef(null);

  /* ── Socket init ── */
  useEffect(() => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const socketClient = io(backendUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      // Called on every (re)connect, so a refreshed token is always used.
      auth: (cb) => {
        supabase.auth.getSession()
          .then(({ data }) => cb({ token: data.session?.access_token }))
          .catch(() => cb({}));
      },
    });

    // The server disconnects when a token expires; socket.io does not retry that itself.
    socketClient.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') socketClient.connect();
    });

    // A handshake rejected as unauthorized is not retried either: refresh the
    // session, then retry with backoff. Stops once there is no session to refresh.
    let retryDelay = 1000;
    let retryTimer = null;
    socketClient.on('connect', () => { retryDelay = 1000; });
    socketClient.on('connect_error', async (err) => {
      if (err.message !== 'unauthorized') return; // other errors retry automatically
      const { data } = await supabase.auth.refreshSession();
      if (!data?.session) return;
      retryTimer = setTimeout(() => socketClient.connect(), retryDelay);
      retryDelay = Math.min(retryDelay * 2, 30000);
    });

    setSocket(socketClient);
    socketRef.current = socketClient;
    return () => {
      clearTimeout(retryTimer);
      socketClient.disconnect();
    };
  }, []);

  // Join rooms now, and again after every reconnect (rooms are lost on disconnect).
  useEffect(() => {
    if (!socket || !user || !activeCompany) return undefined;
    const join = () => {
      socket.emit('user_online', { companyId: activeCompany.id });
      if (activeChat) socket.emit('join_chat', activeChat.id);
    };
    join();
    socket.on('connect', join);
    return () => socket.off('connect', join);
  }, [socket, user, activeCompany, activeChat]);

  /* ── Scroll to bottom ── */
  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  /* ── Fetch chats ── */
  const fetchChatsAndMembers = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [chatRes, compRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}/communication/chats`),
        API.get(`/companies/${activeCompany.id}`),
      ]);
      if (chatRes.data.success && chatRes.data.chats) {
        setChats(chatRes.data.chats);
        if (!activeChat && chatRes.data.chats.length > 0) setActiveChat(chatRes.data.chats[0]);
      }
      if (compRes.data.success) setTeamMembers(compRes.data.company?.company_members || []);
    } catch (err) { console.error(err); }
  }, [activeCompany, activeChat]);

  useEffect(() => { fetchChatsAndMembers(); }, [fetchChatsAndMembers]);

  /* ── Fetch messages ── */
  const fetchMessages = useCallback(async (chatId) => {
    if (!activeCompany || !chatId) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/communication/chats/${chatId}/messages`);
      if (res.data.success) { setMessages(res.data.messages || []); scrollToBottom(false); }
    } catch (err) { console.error(err); }
  }, [activeCompany, scrollToBottom]);

  useEffect(() => {
    if (activeChat) {
      fetchMessages(activeChat.id);
      socketRef.current?.emit('join_chat', activeChat.id);
    }
  }, [activeChat, fetchMessages]);

  /* ── Socket events ── */
  useEffect(() => {
    if (!socket) return;

    const handleNewMsg = (msg) => {
      if (!activeChat || (msg.chat_id !== activeChat.id && msg.chatId !== activeChat.id)) return;
      setMessages(prev => {
        const idx = prev.findIndex(m => m._optimistic && m.content === msg.content);
        if (idx !== -1) { const next = [...prev]; next[idx] = msg; return next; }
        return [...prev, msg];
      });
      scrollToBottom(true);
    };

    const handleTyping = ({ chatId, username }) => {
      if (activeChat && chatId === activeChat.id && username !== user?.name && username !== user?.username) {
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
  }, [socket, activeChat, user, scrollToBottom]);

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
        setMessages(prev => prev.map(m => m._optimisticId === optimisticId ? res.data.message : m));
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
        const dmChat = { ...res.data.chat, name: memberName };
        setChats(prev => prev.some(c => c.id === dmChat.id) ? prev : [...prev, dmChat]);
        setActiveChat(dmChat);
        setShowSidebar(false);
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

  /* ─── RENDER ─────────────────────────────────────────────────── */
  return (
    <div
      className="flex h-full overflow-hidden bg-white animate-fade-in"
      onClick={() => setActiveReactionId(null)}
    >

      {/* ══ SIDEBAR ══════════════════════════════════════════════════ */}
      {/* Mobile: slide-over. Tablet+: persistent pane */}
      <div className={`
        shrink-0 bg-[#f8fafc] border-r border-slate-200/80 flex flex-col
        transition-all duration-300 ease-in-out overflow-hidden
        ${showSidebar ? 'w-full absolute inset-0 z-30 rounded-xl' : 'w-0 absolute'}
        md:static md:w-56 md:block md:z-auto
        lg:w-64
      `}>

        {/* Workspace header */}
        <div className="px-4 py-4 border-b border-slate-200/60 shrink-0 flex items-center justify-between">
          <div>
            <h2 className="font-black text-sm text-slate-900 tracking-tight truncate">{activeCompany?.name || 'Workspace'}</h2>
            <p className="text-[10px] text-emerald-600 font-semibold mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />{onlineCount} online
            </p>
          </div>
          <button onClick={() => setShowSidebar(false)} className="md:hidden p-1.5 rounded-xl hover:bg-slate-200 transition text-slate-500">
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Channels */}
        <div className="px-3 pt-4 pb-2 shrink-0">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Channels</p>
          <div className="space-y-0.5">
            {channelChats.map(c => (
              <button
                key={c.id}
                onClick={() => { setActiveChat(c); setShowSidebar(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all
                  ${activeChat?.id === c.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'}`}
              >
                <Hash className={`w-3.5 h-3.5 shrink-0 ${activeChat?.id === c.id ? 'text-brand' : 'text-slate-400'}`} />
                <span className="truncate">{c.name || 'general'}</span>
              </button>
            ))}
          </div>
        </div>

        {/* DMs */}
        <div className="px-3 flex-1 overflow-y-auto scrollbar-thin pt-3 border-t border-slate-200/60 mt-1">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Direct Messages</p>
          <div className="space-y-0.5">
            {teamMembers.filter(m => m.user_id !== user?.id).map(m => {
              const prof = m.profiles || {};
              const isOnline = onlineUserIds.has(m.user_id);
              const dmChat = dmChats.find(c => c.recipient_user_id === m.user_id);
              const isActive = activeChat?.id === dmChat?.id;
              return (
                <button
                  key={m.user_id}
                  onClick={() => handleOpenDM(m.user_id, prof.name || 'Member')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-all
                    ${isActive ? 'bg-slate-900 text-white font-semibold' : 'text-slate-700 hover:bg-slate-200/70'}`}
                >
                  <div className="relative shrink-0">
                    <div className={`w-6 h-6 rounded-full overflow-hidden flex items-center justify-center font-bold text-[10px]
                      ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {prof.avatar_url ? <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" /> : prof.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <span className={`w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 ring-1 ring-[#f8fafc] ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  </div>
                  <span className="truncate flex-1">{prof.name || 'Team Member'}</span>
                  {isOnline && !isActive && <span className="text-[9px] font-black text-emerald-500 shrink-0">●</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ══ MAIN CHAT ════════════════════════════════════════════════ */}
      <div className={`flex-1 flex flex-col min-w-0 overflow-hidden ${showSidebar ? 'hidden md:flex' : 'flex'}`}>

        {/* Header */}
        <div className="shrink-0 h-14 px-4 flex items-center justify-between border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <button onClick={() => setShowSidebar(true)} className="md:hidden p-2 -ml-1 rounded-xl text-slate-500 hover:bg-slate-100 transition">
              <MessageSquare className="w-4 h-4" />
            </button>
            <div className={`hidden sm:flex w-8 h-8 rounded-xl items-center justify-center ${activeChat?.type === 'DIRECT' ? 'bg-blue-50' : 'bg-brand/15'}`}>
              {activeChat?.type === 'DIRECT' ? <User className="w-4 h-4 text-blue-600" /> : <Hash className="w-4 h-4 text-[#65a30d]" />}
            </div>
            <div>
              <h1 className="font-black text-sm text-slate-900 leading-tight">{activeChat?.name || 'Workspace Chat'}</h1>
              <p className="text-[10px] text-slate-400 font-medium leading-tight hidden sm:block">
                {activeChat?.type === 'DIRECT' ? 'Direct Message' : 'Team channel'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onlineCount > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />{onlineCount} online
              </div>
            )}
            <button type="button" aria-label="Show members" className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition">
              <Users className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages Feed — only this scrolls */}
        <div
          data-lenis-prevent
          className="flex-1 overflow-y-auto py-4 bg-slate-50/40 scrollbar-thin"
        >
          {groupedItems.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400 px-4">
              <MessageSquare className="w-10 h-10 opacity-20" />
              <p className="text-sm font-semibold text-center">No messages yet. Say hello! 👋</p>
            </div>
          )}

          {groupedItems.map((item, idx) => {
            if (item.type === 'date') {
              return (
                <div key={item.id} className="flex items-center gap-3 my-4 px-4">
                  <div className="flex-1 h-px bg-slate-200/80" />
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest bg-white px-3 py-1 rounded-full border border-slate-200/70 shadow-xs shrink-0">
                    {item.dateLabel}
                  </span>
                  <div className="flex-1 h-px bg-slate-200/80" />
                </div>
              );
            }
            const msg = item.data;
            const isMe = getSenderId(msg) === user?.id;
            const prevItem = groupedItems[idx - 1];
            const prevMsg = prevItem?.type === 'message' ? prevItem.data : null;
            return (
              <MessageBubble
                key={item.id}
                msg={msg}
                isMe={isMe}
                prevMsg={prevMsg}
                onReact={handleToggleReaction}
                activeReactionId={activeReactionId}
                setActiveReactionId={setActiveReactionId}
              />
            );
          })}

          <TypingBubble names={typingArray} />
          <div ref={messagesEndRef} className="h-2" />
        </div>

        {/* Input Bar — always docked to bottom */}
        <div className="shrink-0 px-3 py-3 sm:px-4 sm:py-3.5 bg-white border-t border-slate-100">
          <form onSubmit={handleSendMessage} className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              aria-label="Message"
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={`Message ${activeChat?.type === 'DIRECT' ? (activeChat?.name || 'member') : `#${activeChat?.name || 'chat'}`}…`}
              className="flex-1 resize-none bg-slate-100 text-slate-900 text-sm rounded-2xl px-4 py-2.5 placeholder:text-slate-400 border border-transparent focus:outline-none focus:border-slate-300 focus:bg-white transition-all leading-relaxed scrollbar-thin min-h-[40px] max-h-32"
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={!inputText.trim()}
              className="shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center transition-all
                disabled:bg-slate-100 disabled:text-slate-300 disabled:cursor-not-allowed
                enabled:bg-slate-900 enabled:text-white enabled:hover:bg-brand enabled:hover:text-slate-900 enabled:shadow-sm enabled:active:scale-95"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}