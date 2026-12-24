import Avatar from '../components/ui/Avatar';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Send, Hash, ChevronLeft, X, Check, Paperclip } from 'lucide-react';
import { openSocket } from '../services/socket';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { useIsPhone } from '../hooks/useIsPhone';
import useLostConnection from '../hooks/useLostConnection';
import useLive, { announceChange } from '../hooks/useLive';
import useTyping from '../hooks/useTyping';
import useAttachments from '../hooks/useAttachments';
import { peekSaved } from '../services/savedData';
import { amend, confirm, merge, recall, receive, remember, remove, setReadingChat } from '../services/chatMemory';
import { clearChatAlert } from '../services/push';
import { useConfirm } from '../context/confirmStore';
import { mergeReads, messageText, seenBy, withRead } from '../utils/chat';
import LoadFailed from '../components/LoadFailed';
import ConversationList from '../components/chat/ConversationList';
import Message from '../components/chat/Message';
import MessageMenu from '../components/chat/MessageMenu';
import ChosenFiles from '../components/chat/ChosenFiles';
import PhotoView from '../components/chat/PhotoView';
import { chooseFiles } from '../utils/files';

const ASK_MS = 4000; // while the live connection is down
const LINKS_MS = 25 * 60 * 1000; // the server's links to photos and files work for at least 30 minutes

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

const TypingDots = () => <span className="flex shrink-0 items-center gap-0.5" role="img" aria-label="Typing"><span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" /></span>;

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
  const [thread, setThread] = useState({ chatId: null, messages: null }); // messages: null while loading
  const [threadFailed, setThreadFailed] = useState(false);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [reads, setReads] = useState({}); // { chatId: who has read it, and when }
  const [menuId, setMenuId] = useState(null); // the message whose options are open
  const [draftFor, setDraftFor] = useState(null); // { chatId, kind: 'reply' | 'edit', message, kept }: what the message field is for
  const ask = useConfirm();

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null); // the message whose photo fills the screen
  const closePhoto = useCallback(() => setPhoto(null), []);
  const localIds = useRef(0);
  const sending = useRef(Promise.resolve()); // messages leave one after the other, so they arrive in order

  const activeId = activeChat?.id;
  const userId = user?.id;
  const companyId = activeCompany?.id;
  const { typing, type, stop: stopTyping } = useTyping(socket, activeId);
  const files = useAttachments(activeId);
  const lost = useLostConnection(socket);
  const messages = (thread.chatId === activeId && thread.messages) || [];
  const loadingThread = Boolean(activeId) && !(thread.chatId === activeId && thread.messages);
  const shownId = useRef(null);
  useEffect(() => {
    shownId.current = activeId;
    setReadingChat(activeId);
    return () => setReadingChat(null);
  }, [activeId]);

  // Changes the messages of a conversation, open or not. One that was never opened is left to load when it is.
  const change = useCallback((chatId, update) => {
    const before = recall(userId, chatId);
    if (!before) return;
    const next = update(before);
    remember(userId, chatId, next);
    if (chatId === shownId.current) setThread({ chatId, messages: next });
  }, [userId]);

  /* ── Socket init ── */
  useEffect(() => {
    const { socket: socketClient, close } = openSocket();
    setSocket(socketClient);
    return close;
  }, []);

  // Enter now, and again after every reconnect (rooms are lost on disconnect).
  useEffect(() => {
    if (!socket || !userId || !companyId) return undefined;
    const enter = () => socket.emit('user_online', { companyId });
    if (socket.connected) enter();
    socket.on('connect', enter);
    return () => socket.off('connect', enter);
  }, [socket, userId, companyId]);
  useEffect(() => {
    if (!socket || !activeId) return undefined;
    const enter = () => socket.emit('join_chat', activeId);
    if (socket.connected) enter();
    socket.on('connect', enter);
    return () => socket.off('connect', enter);
  }, [socket, activeId]);

  /* ── Scroll to bottom ── */
  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  // Once the newest message is on the page, however it came. Without a new one, stay where they are reading.
  const newestId = messages.at(-1)?.id;
  const scrolledChat = useRef(null);
  useEffect(() => {
    if (!newestId) return;
    scrollToBottom(scrolledChat.current === activeId);
    scrolledChat.current = activeId;
  }, [activeId, newestId, scrollToBottom]);

  // Chosen files take room above the field: the newest message stays in sight.
  const choosing = files.items.length > 0;
  useEffect(() => { if (choosing) scrollToBottom(false); }, [choosing, scrollToBottom]);

  // Desktop: a link to a conversation (a tapped alert) opens it once the list is here.
  const linked = !isPhone && openId ? chats.find((c) => c.id === openId) : null;
  useEffect(() => { if (linked) { setChosenChat(linked); setParams({}, { replace: true }); } }, [linked, setParams]);

  const openChat = useCallback((chat) => {
    if (isPhone) setParams({ chat: chat.id });
    else setChosenChat(chat);
  }, [isPhone, setParams]);
  // Back to the list. Opened from a link, there is no list behind it to go back to.
  const closeChat = () => { if (window.history.state?.idx > 0) window.history.back(); else setParams({}, { replace: true }); };

  /* ── Fetch chats ── */
  const showChats = useCallback((list, members) => {
    const reading = document.hidden ? null : shownId.current;
    setChats(list.map((c) => (c.id === reading ? { ...c, unread: 0 } : c)));
    setChosenChat((current) => current || list[0] || null);
    setTeamMembers(members);
    setListState('ready');
  }, []);
  const listLoaded = useRef(false);
  const fetchChatsAndMembers = useCallback(async () => {
    if (!companyId) return;
    const urls = [`/companies/${companyId}/communication/chats`, `/companies/${companyId}`];
    if (!listLoaded.current) {
      // Phones: what was there last time, until the answer is here.
      Promise.all(urls.map((url) => peekSaved(userId, url))).then(([saved, company]) => {
        if (saved?.chats && company?.company && !listLoaded.current) showChats(saved.chats, company.company.company_members || []);
      });
    }
    try {
      const [chatRes, compRes] = await Promise.all(urls.map((url) => API.get(url)));
      listLoaded.current = true;
      showChats(chatRes.data.chats || [], compRes.data.company?.company_members || []);
    } catch (err) {
      console.error(err);
      setListState((state) => (state === 'ready' ? state : 'failed'));
    }
  }, [companyId, userId, showChats]);

  useEffect(() => { fetchChatsAndMembers(); }, [fetchChatsAndMembers]);

  // Opening a conversation reads it, and so does a message that arrives while it is open and visible.
  const markRead = useCallback(async (chatId) => {
    setChats((prev) => prev.map((c) => (c.id === chatId && c.unread ? { ...c, unread: 0 } : c)));
    clearChatAlert(chatId).catch(() => {});
    try {
      await API.post(`/companies/${activeCompany.id}/communication/chats/${chatId}/read`);
      announceChange('chat');
    } catch (err) { console.error(err); }
  }, [activeCompany]);

  /* ── Fetch messages ── */
  const fetchMessages = useCallback(async (chatId) => {
    if (!companyId || !chatId) return;
    const url = `/companies/${companyId}/communication/chats/${chatId}/messages`;
    const askedAt = Date.now();
    const show = (list) => {
      const next = merge(recall(userId, chatId) || [], list, askedAt);
      remember(userId, chatId, next);
      // A slow answer for a conversation that is no longer open waits in memory.
      if (chatId === shownId.current) setThread({ chatId, messages: next });
    };
    if (!recall(userId, chatId)) {
      peekSaved(userId, url).then((saved) => { if (saved?.messages && !recall(userId, chatId)) show(saved.messages); });
    }
    try {
      const res = await API.get(url);
      if (!res.data.success) return;
      if (res.data.seen) setReads((prev) => ({ ...prev, [chatId]: mergeReads(prev[chatId], res.data.seen) }));
      show(res.data.messages || []);
    } catch (err) {
      console.error(err);
      if (chatId === shownId.current && !recall(userId, chatId)) setThreadFailed(true);
    }
  }, [companyId, userId]);

  // A conversation opened before shows at once, then catches up.
  useEffect(() => {
    setThreadFailed(false);
    if (!activeId) return;
    setThread({ chatId: activeId, messages: recall(userId, activeId) });
    scrollToBottom(false);
    fetchMessages(activeId);
    markRead(activeId);
  }, [activeId, userId, fetchMessages, markRead, scrollToBottom]);

  // While the live connection is down, messages come by asking, and are read then.
  const newestTheirs = messages.at(-1)?.sender_id !== userId;
  useEffect(() => {
    if (lost && activeId && newestId && newestTheirs && !document.hidden) markRead(activeId);
  }, [lost, activeId, newestId, newestTheirs, markRead]);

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

  // While the live connection is down, ask every few seconds instead.
  useEffect(() => {
    if (!lost) return undefined;
    const ask = () => { if (document.hidden) return; fetchChatsAndMembers(); if (activeId) fetchMessages(activeId); };
    ask();
    const timer = setInterval(ask, ASK_MS);
    return () => clearInterval(timer);
  }, [lost, activeId, fetchChatsAndMembers, fetchMessages]);

  // A conversation left open gets new links before the old ones stop working.
  useEffect(() => {
    if (!activeId) return undefined;
    const timer = setInterval(() => { if (!document.hidden) fetchMessages(activeId); }, LINKS_MS);
    return () => clearInterval(timer);
  }, [activeId, fetchMessages]);

  // The same after coming back to the app, or when data kept on the phone was shown first.
  useLive(() => { fetchChatsAndMembers(); if (activeId) fetchMessages(activeId); }, ['messages']);

  /* ── Socket events ── */
  useEffect(() => {
    if (!socket) return;

    const handleNewMsg = (msg) => {
      const chatId = msg.chat_id;
      const mine = msg.sender_id === user?.id;
      const open = chatId === activeChat?.id;
      const seen = open && !document.hidden;
      setChats(prev => prev.map(c => (c.id === chatId
        ? { ...c, last_message: msg, unread: mine || seen ? c.unread || 0 : (c.unread || 0) + 1 }
        : c)));
      if (open && !recall(userId, chatId)) remember(userId, chatId, []); // still loading: kept, and merged with the answer
      change(chatId, (shown) => receive(shown, msg, mine));
      if (!open) {
        // A conversation that is new to us is not in the list yet.
        if (!chats.some(c => c.id === chatId)) fetchChatsAndMembers();
        return;
      }
      if (seen && !mine) markRead(chatId);
      scrollToBottom(true);
    };
    const handlePresence = ({ onlineUserIds: ids }) => setOnlineUserIds(new Set(ids || []));
    const handleReaction = ({ messageId, reactions }) => { if (activeId) change(activeId, (shown) => shown.map(m => (m.id === messageId ? { ...m, reactions } : m))); };

    const handleChanged = (msg) => {
      change(msg.chat_id, (shown) => amend(shown, msg));
      setChats((prev) => prev.map((c) => (c.last_message?.id === msg.id ? { ...c, last_message: { ...c.last_message, ...msg } } : c)));
    };
    // Unread counts and the line in the list may both depend on it.
    const handleRemoved = ({ id, chat_id: chatId }) => { change(chatId, (shown) => remove(shown, id)); fetchChatsAndMembers(); announceChange('chat'); };
    const handleRead = ({ chatId, userId: reader, at }) => setReads((prev) => ({ ...prev, [chatId]: withRead(prev[chatId], reader, at) }));

    socket.on('new_message', handleNewMsg);
    socket.on('message_changed', handleChanged);
    socket.on('message_removed', handleRemoved);
    socket.on('chat_read', handleRead);
    socket.on('presence_update', handlePresence);
    socket.on('message_reaction_updated', handleReaction);

    return () => {
      socket.off('new_message', handleNewMsg);
      socket.off('message_changed', handleChanged);
      socket.off('message_removed', handleRemoved);
      socket.off('chat_read', handleRead);
      socket.off('presence_update', handlePresence);
      socket.off('message_reaction_updated', handleReaction);
    };
  }, [socket, activeId, activeChat, chats, user, userId, change, scrollToBottom, fetchChatsAndMembers, markRead]);

  /* ── Reply, edit, delete ── */
  const draft = draftFor?.chatId === activeId ? draftFor : null;
  const startDraft = (kind, message) => {
    // An unfinished message comes back after an edit.
    const kept = draft?.kind === 'edit' ? draft.kept : inputText;
    // The bar above the field takes room: keep the newest message in view for someone who is at the end.
    const area = messagesEndRef.current?.parentElement;
    const atEnd = area && area.scrollHeight - area.scrollTop - area.clientHeight < 80;
    setDraftFor({ chatId: activeId, kind, message, kept });
    setInputText(kind === 'edit' ? message.content : kept);
    stopTyping();
    setTimeout(() => { const field = inputRef.current; field?.focus(); field?.setSelectionRange(field.value.length, field.value.length); if (atEnd) scrollToBottom(false); }, 0);
  };
  const endDraft = () => { if (draft?.kind === 'edit') setInputText(draft.kept); setDraftFor(null); };
  // An edit belongs to its conversation: leaving it gives the field back.
  const leftEdit = draftFor?.kind === 'edit' && draftFor.chatId !== activeId;
  useEffect(() => { if (leftEdit) { setInputText(draftFor.kept); setDraftFor(null); } }, [leftEdit, draftFor]);

  // The server has the last word: someone may have seen the message a moment ago.
  const refused = (err, chatId) => {
    toast.error(err.response?.data?.message || 'Something went wrong. Try again.');
    fetchMessages(chatId);
  };
  const saveEdit = async (message, text) => {
    const chatId = activeId;
    endDraft();
    if (text === message.content) return;
    change(chatId, (shown) => amend(shown, { ...message, content: text, edited_at: new Date().toISOString() }));
    try { await API.patch(`/companies/${companyId}/communication/messages/${message.id}`, { content: text }); } catch (err) { refused(err, chatId); }
  };
  const act = async (action, message) => {
    const chatId = activeId;
    const url = `/companies/${companyId}/communication/messages/${message.id}`;
    setMenuId(null);
    if (action === 'reply' || action === 'edit') { startDraft(action, message); return; }
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(message.content); toast.success('Copied'); } catch { toast.error('Could not copy the text'); }
      return;
    }
    const everyone = action === 'delete';
    if (!(await ask({
      title: everyone ? 'Delete for everyone?' : 'Delete for you?',
      message: everyone ? 'Nobody in this chat will be able to read it. This cannot be undone.' : 'It disappears from your chat only. Others can still read it. This cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    }))) return;
    try {
      const { data } = await (everyone ? API.delete(url) : API.post(`${url}/hide`));
      change(chatId, (shown) => (data.message ? amend(shown, data.message) : remove(shown, message.id)));
      if (draft?.message.id === message.id) endDraft();
      fetchChatsAndMembers();
    } catch (err) { refused(err, chatId); }
  };
  const showQuoted = (id) => {
    const el = document.getElementById(`message-${id}`);
    if (!el) { toast('That message is further back.'); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('bg-surface-2');
    setTimeout(() => el.classList.remove('bg-surface-2'), 1400);
  };

  /* ── OPTIMISTIC SEND ── */
  // Shows the message at once and sends it after those before it. `file`: { file, photo, url, preview, width, height }.
  const post = (chatId, text, answered, file) => {
    localIds.current += 1;
    const localId = `opt-${localIds.current}`;
    const mine = {
      id: localId,
      _optimistic: true,
      content: text,
      sender_id: userId,
      sender: { name: user?.name, avatar_url: user?.avatar_url },
      created_at: new Date().toISOString(),
      reactions: [],
      reply: answered ? { id: answered.id, sender_id: answered.sender_id, name: answered.sender?.name || 'Team member', text: messageText(answered) } : null,
      ...(file && {
        file_url: URL.createObjectURL(file.file),
        file_name: file.photo ? 'Photo' : file.file.name,
        file_meta: { type: file.file.type, size: file.file.size, width: file.width, height: file.height },
        ...(file.photo && { _preview: file.url }),
      }),
    };
    change(chatId, (shown) => [...shown, mine]);

    let body = { content: text, reply_to: answered?.id };
    if (file) {
      body = new FormData();
      const parts = { content: text, reply_to: answered?.id, width: file.width, height: file.height, file: file.file, preview: file.preview };
      Object.entries(parts).forEach(([key, value]) => { if (value) body.append(key, value); });
    }
    sending.current = sending.current.then(async () => {
      try {
        const res = await API.post(`/companies/${companyId}/communication/chats/${chatId}/messages`, body);
        const sent = res.data.message;
        change(chatId, (shown) => confirm(shown, localId, sent));
        setChats(prev => prev.map(c => (c.id === chatId ? { ...c, last_message: sent } : c)));
      } catch (err) {
        change(chatId, (shown) => shown.map(m => (m.id === localId ? { ...m, _failed: true, _optimistic: false } : m)));
        toast.error([409, 413, 415, 429].includes(err.response?.status) ? err.response.data.message : 'Failed to send message');
      }
    });
  };

  const handleSendMessage = (e) => {
    e?.preventDefault();
    const text = inputText.trim();
    if (!activeChat) return;
    if (draft?.kind === 'edit') { if (text) saveEdit(draft.message, text); return; }
    if (files.waiting || (!text && !files.items.length)) return;
    const answered = draft?.message;

    setInputText('');
    setDraftFor(null);
    files.clear();
    inputRef.current?.focus();
    stopTyping();

    const chatId = activeChat.id;
    if (!recall(userId, chatId)) remember(userId, chatId, []); // written before the conversation loaded
    // Each file is a message of its own. The text and the reply go with the first.
    const [first, ...others] = files.items;
    post(chatId, text, answered, first?.ready);
    others.forEach((item) => post(chatId, '', null, item.ready));
    scrollToBottom(true);
  };
  const handlePaste = (e) => {
    const pasted = [...(e.clipboardData?.files || [])];
    if (!pasted.length || draft?.kind === 'edit') return;
    e.preventDefault();
    files.add(pasted);
  };

  const canSend = Boolean(activeChat) && (draft?.kind === 'edit' ? Boolean(inputText.trim()) : !files.waiting && Boolean(inputText.trim() || files.items.length));

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && draft) { e.preventDefault(); endDraft(); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }
  };

  /* ── DM ── */
  const handleOpenDM = async (memberUserId, memberName) => {
    if (memberUserId === user?.id) return;
    const known = chats.find((c) => c.type === 'DIRECT' && c.recipient_user_id === memberUserId);
    if (known) { openChat(known); return; }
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
      if (res.data.success) { change(activeId, (shown) => shown.map(m => (m.id === messageId ? { ...m, reactions: res.data.reactions } : m))); }
    } catch { console.error('Reaction error'); }
  };

  const channelChats = chats.filter(c => c.type !== 'DIRECT');
  const dmChats = chats.filter(c => c.type === 'DIRECT');
  const groupedItems = groupMessagesByDate(messages);
  const onlineCount = teamMembers.filter(m => onlineUserIds.has(m.user_id)).length;

  const conversation = (active) => `relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${active ? 'bg-surface-2 font-medium text-fg' : 'text-fg-2 hover:bg-surface-2/60 hover:text-fg'}`;
  const mark = <span aria-hidden="true" className="absolute bottom-1.5 left-0 top-1.5 w-0.5 bg-accent-text" />;
  const isDirect = activeChat?.type === 'DIRECT';
  const seen = reads[activeId];
  const menuMessage = messages.find((m) => m.id === menuId);
  const nameOf = (id) => teamMembers.find((m) => m.user_id === id)?.profiles?.name || 'Team member';

  /* ─── RENDER ─────────────────────────────────────────────────── */
  return (
    <div className="relative flex h-full overflow-hidden">
      {isPhone && !activeChat && (
        <ConversationList
          state={listState}
          chats={chats}
          members={teamMembers.filter((m) => m.user_id !== user?.id)}
          me={user?.id}
          online={onlineUserIds}
          typing={typing}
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
                  {typing[c.id]?.length > 0 && activeChat?.id !== c.id && <TypingDots />}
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
                {typing[dmChat?.id]?.length > 0 && !active && <TypingDots />}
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
            <p className="text-2xs leading-tight text-fg-3">{!activeChat ? 'Choose a conversation' : lost ? 'Connecting. Messages may take a few seconds.' : isDirect ? 'Only the two of you' : 'Channel'}</p>
          </div>
        </header>

        <div data-lenis-prevent className="scrollbar-thin flex-1 overflow-y-auto py-3">
          {loadingThread && (threadFailed
            ? <LoadFailed onRetry={() => { setThreadFailed(false); fetchMessages(activeId); }} />
            : (
              <div role="status" aria-label="Loading messages" className="space-y-5 px-4">
                {['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5'].map((width) => (
                  <div key={width} className="flex gap-3">
                    <span className="skeleton-shimmer h-8 w-8 shrink-0 rounded-full" />
                    <span className="flex-1 space-y-2 pt-1"><span className="skeleton-shimmer block h-3 w-24" /><span className={`skeleton-shimmer block h-3.5 ${width}`} /></span>
                  </div>
                ))}
              </div>
            ))}
          {groupedItems.length === 0 && !loadingThread && (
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
              <Message
                key={item.id}
                msg={msg}
                me={userId}
                grouped={prevItem?.type === 'message' && prevItem.data.sender_id === msg.sender_id && !msg.reply}
                seen={msg.sender_id === userId && seenBy(seen, msg).length > 0}
                onMenu={(m) => setMenuId(m.id)}
                onReact={handleToggleReaction}
                onOpenQuote={showQuoted}
                onOpenPhoto={setPhoto}
              />
            );
          })}

          <div ref={messagesEndRef} className="h-2" />
        </div>

        <div className="h-5 shrink-0 px-5" aria-live="polite">
          <TypingBubble names={typing[activeId] || []} />
        </div>

        <form onSubmit={handleSendMessage} className="shrink-0 px-3 pb-3 sm:px-4 sm:pb-4">
          {draft && (
            <div className="mb-2 flex items-center gap-2 border-l-2 border-accent-text pl-3">
              <p className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-fg-2">{draft.kind === 'edit' ? 'Editing your message' : `Replying to ${draft.message.sender_id === userId ? 'yourself' : draft.message.sender?.name || 'Team member'}`}</span>
                <span className="block truncate text-xs text-fg-3">{messageText(draft.message)}</span>
              </p>
              <button type="button" onClick={endDraft} aria-label={draft.kind === 'edit' ? 'Stop editing' : 'Remove the reply'} className="flex h-10 w-10 shrink-0 items-center justify-center text-fg-3 hover:text-fg"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          )}
          {draft?.kind !== 'edit' && <ChosenFiles items={files.items} onDrop={files.drop} />}
          <div className="flex items-end gap-1 rounded-2xl border border-line bg-surface p-1.5 transition-colors focus-within:border-line-strong">
            {draft?.kind !== 'edit' && (
              <button type="button" onClick={() => chooseFiles(files.add)} disabled={!activeChat} aria-label="Add photos or files" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg disabled:opacity-50">
                <Paperclip className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              aria-label="Message"
              value={inputText}
              disabled={!activeChat}
              onChange={(e) => { setInputText(e.target.value); if (draft?.kind !== 'edit') type(e.target.value); }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={activeChat ? `Message ${isDirect ? activeChat.name || 'member' : `#${activeChat.name || 'chat'}`}` : 'Choose a conversation first'}
              className="scrollbar-thin max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-1.5 py-2 text-sm leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none focus-visible:!outline-none"
            />
            <button type="submit" aria-label={draft?.kind === 'edit' ? 'Save changes' : 'Send message'} disabled={!canSend} className="ws-btn-primary !h-9 !w-9 shrink-0 !p-0">
              {draft?.kind === 'edit' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          <p className="mt-1.5 hidden px-1 text-2xs text-fg-3 sm:block">Enter sends. Shift and Enter starts a new line.</p>
        </form>
      </section>}

      <MessageMenu
        msg={menuMessage}
        me={userId}
        direct={isDirect}
        viewers={menuMessage ? seenBy(seen, menuMessage).map(nameOf) : []}
        members={seen?.members || 0}
        onReact={(emoji) => { setMenuId(null); handleToggleReaction(menuId, emoji); }}
        onAction={(action) => act(action, menuMessage)}
        onClose={() => setMenuId(null)}
      />
      <PhotoView msg={photo} me={userId} onClose={closePhoto} />
    </div>
  );
}
