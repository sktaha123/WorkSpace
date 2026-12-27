import React, { useState, useEffect, useRef, useCallback, useLayoutEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Mic, Send, ChevronLeft, X, Check, Plus } from 'lucide-react';
import { openSocket } from '../services/socket';
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useIsPhone } from '../hooks/useIsPhone';
import useAsked from '../hooks/useAsked';
import useLostConnection from '../hooks/useLostConnection';
import useLive, { announceChange } from '../hooks/useLive';
import useTyping from '../hooks/useTyping';
import useAttachments from '../hooks/useAttachments';
import useVoice, { canRecord } from '../hooks/useVoice';
import { VoiceRecorder } from '../components/chat/Voice';
import useMentions from '../hooks/useMentions';
import useUnsent from '../hooks/useUnsent';
import { drop, listenSent, post, retry } from '../services/outbox';
import { peekSaved } from '../services/savedData';
import { amend, amendTask, forget, merge, prepend, recall, receive, remember, remove, setReadingChat } from '../services/chatMemory';
import { clearChatAlert } from '../services/push';
import { useConfirm } from '../context/confirmStore';
import { firstNew, mergeReads, messageText, seenBy, withRead, withUnsent } from '../utils/chat';
import useMessageSearch from '../hooks/useMessageSearch';
import MessageResults from '../components/chat/MessageResults';
import ChatFace from '../components/chat/ChatFace';
import ConversationList from '../components/chat/ConversationList';
import Thread from '../components/chat/Thread';
import usePins from '../hooks/usePins';
import Pinned from '../components/chat/Pinned';
import GroupInfo from '../components/chat/GroupInfo';
import NewGroup from '../components/chat/NewGroup';
import useWorkspacePeople from '../components/projects/useWorkspacePeople';
import MuteButton from '../components/chat/MuteButton';
import { useMuted } from '../services/chatMutes';
import AddMenu from '../components/chat/AddMenu';
import ShareTask from '../components/chat/ShareTask';
import NewPoll from '../components/chat/NewPoll';
import useMyTeam from '../hooks/useMyTeam';
import MakeTask from '../components/chat/MakeTask';
import { usePermissions } from '../hooks/usePermissions';
import MessageMenu from '../components/chat/MessageMenu';
import MentionList from '../components/chat/MentionList';
import ChosenFiles from '../components/chat/ChosenFiles';
import PhotoView from '../components/chat/PhotoView';
import { isMentioned, MENTION_LIST, mentionOption } from '../utils/mentions';
import { chooseFiles } from '../utils/files';

const ASK_MS = 4000; // while the live connection is down
const LINKS_MS = 25 * 60 * 1000; // the server's links to photos and files work for at least 30 minutes

/* ─── Who is typing ───────────────────────────────────────────── */
function TypingBubble({ names }) {
  if (!names.length) return null;
  return (
    <p className="ws-glass mb-1.5 ml-1 flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs text-fg-2">
      {names.join(', ')} {names.length === 1 ? 'is' : 'are'} typing
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </p>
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
  const activeChat = isPhone ? chats.find((c) => c.id === openId) || null : chats.find((c) => c.id === chosenChat?.id) || chosenChat;
  const [thread, setThread] = useState({ chatId: null, messages: null }); // messages: null while loading
  const [threadFailed, setThreadFailed] = useState(false);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [reads, setReads] = useState({}); // { chatId: who has read it, and when }
  const [menuId, setMenuId] = useState(null); // the message whose options are open
  const [draftFor, setDraftFor] = useState(null); // { chatId, kind: 'reply' | 'edit', message, kept }: what the message field is for
  const [older, setOlder] = useState({}); // { chatId: { before, loading, failed } }: the messages before those shown
  const [line, setLine] = useState(null); // { chatId, id }: the first message since this person last looked
  const [query, setQuery] = useState(''); // what is searched for: people, channels and messages
  const [target, setTarget] = useState(null); // { chatId, id, at }: a message found by searching, to go to
  const [caughtUp, setCaughtUp] = useState(null); // the conversation whose newest page is here
  const ask = useConfirm();
  const navigate = useNavigate();
  const { canManage, mayAll } = usePermissions();
  const makesGroups = mayAll('CHAT_GROUPS');
  const writesNews = mayAll('CHAT_NEWS');
  useAsked({ group: makesGroups && (() => setGroupView('new')) }, listState === 'ready');
  const pinsAndPolls = mayAll('CHAT_PIN');
  const [adding, setAdding] = useState(null); // 'menu' | 'task' | 'poll': what is being added to the conversation
  const [taskFrom, setTaskFrom] = useState(null); // the message a task is being made from

  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null); // the message whose photo fills the screen
  const closePhoto = useCallback(() => setPhoto(null), []);

  const activeId = activeChat?.id;
  const userId = user?.id;
  const companyId = activeCompany?.id;
  const search = useMessageSearch(companyId, query);
  const { typing, type, stop: stopTyping } = useTyping(socket, activeId);
  const { pins, pinnedIds, setPin, reload: reloadPins } = usePins(companyId, activeId, socket);
  const muted = useMuted();
  const files = useAttachments(activeId);
  const lost = useLostConnection(socket);
  const queued = useUnsent(user);
  const messages = useMemo(() => {
    const arrived = (thread.chatId === activeId && thread.messages) || [];
    return withUnsent(arrived, queued[activeId] || []);
  }, [thread, activeId, queued]);
  const loadingThread = Boolean(activeId) && !(thread.chatId === activeId && thread.messages);
  const shownId = useRef(null);
  const olderNow = useRef(older);
  useEffect(() => { olderNow.current = older; });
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

  const newestId = messages.at(-1)?.id;

  // Desktop: a link to a conversation (a tapped alert) opens it once the list is here.
  const linked = !isPhone && openId ? chats.find((c) => c.id === openId) : null;
  useEffect(() => { if (linked) { setChosenChat(linked); setParams({}, { replace: true }); } }, [linked, setParams]);

  const openChat = useCallback((chat) => {
    if (isPhone) setParams({ chat: chat.id });
    else setChosenChat(chat);
  }, [isPhone, setParams]);
  // Back to the list. Opened from a link, there is no list behind it to go back to.
  const closeChat = () => { if (window.history.state?.idx > 0) window.history.back(); else setParams({}, { replace: true }); };

  /* ── Groups ── */
  const [groupView, setGroupView] = useState(null); // 'new' | 'info'
  const workspace = useWorkspacePeople(companyId, Boolean(groupView));
  const keepChat = (chat) => setChats((prev) => (prev.some((c) => c.id === chat.id) ? prev.map((c) => (c.id === chat.id ? { ...c, ...chat } : c)) : [...prev, { last_message: null, unread: 0, ...chat }]));
  const forgetChat = useCallback((chatId) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    setChosenChat((current) => (current?.id === chatId ? null : current));
    forget(chatId);
  }, []);

  /* ── Fetch chats ── */
  const showChats = useCallback((list, members) => {
    const reading = document.hidden ? null : shownId.current;
    setChats(list.map((c) => (c.id === reading ? { ...c, unread: 0, mentioned: false } : c)));
    // A group or project this person is no longer in closes.
    setChosenChat((current) => (current && (!current.member_ids || list.some((c) => c.id === current.id)) ? current : list.find((c) => c.type === 'COMPANY') || list[0] || null));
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
    setChats((prev) => prev.map((c) => (c.id === chatId && c.unread ? { ...c, unread: 0, mentioned: false } : c)));
    clearChatAlert(chatId).catch(() => {});
    try {
      await API.post(`/companies/${activeCompany.id}/communication/chats/${chatId}/read`);
      announceChange('chat');
    } catch (err) { console.error(err); }
  }, [activeCompany]);

  /* ── Fetch messages ── */
  // `opening`: the newest page only, and the line above everything unread. `returning`: the line above what this screen
  // did not show yet.
  const fetchMessages = useCallback(async (chatId, { opening = false, returning = false } = {}) => {
    if (!companyId || !chatId) return;
    const url = `/companies/${companyId}/communication/chats/${chatId}/messages`;
    const askedAt = Date.now();
    const show = (list, before = null) => {
      list.forEach((m) => drop(m.id)); // sent after all, though the answer never came
      const next = merge(recall(userId, chatId) || [], list, askedAt, !opening);
      if (next[0]?.id === list[0]?.id) setOlder((prev) => ({ ...prev, [chatId]: { before } }));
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
      const list = res.data.messages || [];
      if (opening || returning) {
        const known = returning ? new Set((recall(userId, chatId) || []).map((m) => m.id)) : new Set();
        const id = firstNew(list, userId, res.data.seen, known);
        if (id && chatId === shownId.current) setLine({ chatId, id });
      }
      show(list, res.data.before);
    } catch (err) {
      console.error(err);
      if (chatId === shownId.current && !recall(userId, chatId)) setThreadFailed(true);
    }
  }, [companyId, userId]);

  const arrived = useCallback(() => setTarget(null), []);
  const loadingOlder = useRef(null);
  /** Fetches the page before what is shown, or everything back to the time `from`. Resolves to whether there may be more. */
  const loadOlder = useCallback((from) => {
    const chatId = shownId.current;
    const { before } = olderNow.current[chatId] || {};
    if (!before) return Promise.resolve(false);
    if (loadingOlder.current?.chatId === chatId) return loadingOlder.current.request;
    const top = recall(userId, chatId)?.[0]?.id;
    // The conversation may have been read anew meanwhile: this page would not fit on top of it, and a gap would stay.
    const fits = () => recall(userId, chatId)?.[0]?.id === top;
    const mark = (state) => setOlder((prev) => ({ ...prev, [chatId]: state }));
    mark({ before, loading: true });
    const request = API.get(`/companies/${companyId}/communication/chats/${chatId}/messages`, { params: { before, from }, noSaved: true }).then(({ data }) => {
      if (!fits()) return true;
      change(chatId, (shown) => prepend(shown, data.messages));
      mark({ before: data.before });
      return Boolean(data.before);
    }, (err) => {
      console.error(err);
      if (fits()) mark({ before, failed: true });
      return false;
    }).finally(() => { if (loadingOlder.current?.request === request) loadingOlder.current = null; });
    loadingOlder.current = { chatId, request };
    return request;
  }, [companyId, userId, change]);

  // A conversation opened before shows at once, then catches up. It is marked as read after that: the answer says from
  // where it was unread.
  useEffect(() => {
    setThreadFailed(false);
    if (!activeId) return;
    setThread({ chatId: activeId, messages: recall(userId, activeId) });
    setLine(null);
    setCaughtUp(null);
    fetchMessages(activeId, { opening: true }).then(() => { if (shownId.current === activeId) { setCaughtUp(activeId); markRead(activeId); } });
  }, [activeId, userId, fetchMessages, markRead]);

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
    const catchUp = () => { if (activeChat) fetchMessages(activeChat.id, { returning: true }); fetchChatsAndMembers(); reloadPins(); };
    socket.io.on('reconnect', catchUp);
    return () => socket.io.off('reconnect', catchUp);
  }, [socket, activeChat, fetchMessages, fetchChatsAndMembers, reloadPins]);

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
  useLive(() => { fetchChatsAndMembers(); reloadPins(); if (activeId) fetchMessages(activeId, { returning: true }); }, ['messages']);

  // Messages from here that reached the server, also when the live connection is down.
  useEffect(() => listenSent((item, message) => {
    change(item.chatId, (shown) => receive(shown, message));
    setChats((prev) => prev.map((c) => (c.id === item.chatId ? { ...c, last_message: message } : c)));
  }), [change]);

  /* ── Socket events ── */
  useEffect(() => {
    if (!socket) return;

    const handleNewMsg = (msg) => {
      const chatId = msg.chat_id;
      drop(msg.id);
      const mine = msg.sender_id === user?.id;
      const open = chatId === activeChat?.id;
      const seen = open && !document.hidden;
      setChats(prev => prev.map(c => (c.id === chatId
        ? { ...c, last_message: msg, unread: mine || seen ? c.unread || 0 : (c.unread || 0) + 1, mentioned: c.mentioned || (!mine && !seen && isMentioned(msg, userId)) }
        : c)));
      if (open && !recall(userId, chatId)) remember(userId, chatId, []); // still loading: kept, and merged with the answer
      change(chatId, (shown) => receive(shown, msg));
      if (!open) {
        // A conversation that is new to us is not in the list yet.
        if (!chats.some(c => c.id === chatId)) fetchChatsAndMembers();
        return;
      }
      if (mine) return;
      if (seen) markRead(chatId);
      else if (!activeChat.unread) setLine({ chatId, id: msg.id }); // arrived while the app was in the background
    };
    const handlePresence = ({ onlineUserIds: ids }) => setOnlineUserIds(new Set(ids || []));
    const handleReaction = ({ messageId, reactions }) => { if (activeId) change(activeId, (shown) => shown.map(m => (m.id === messageId ? { ...m, reactions } : m))); };

    const handleTask = ({ id, chat_id: chatId, task_id: taskId }) => change(chatId, (shown) => shown.map((m) => (m.id === id ? { ...m, task_id: taskId } : m)));
    // Shared tasks follow what happens to them. A closed conversation is read again when it is opened.
    const handleTaskChanged = ({ id, title, status, deadline, assigned_to, stuck_reason }) => { if (activeId) change(activeId, (shown) => amendTask(shown, id, { title, status, deadline, assigned_to, stuck_reason })); };
    const handleTaskGone = ({ taskId }) => { if (activeId) change(activeId, (shown) => amendTask(shown, taskId, null)); };
    const handleVotes = ({ id, chat_id: chatId, votes }) => change(chatId, (shown) => shown.map((m) => (m.id === id && m.poll ? { ...m, poll: { ...m.poll, votes } } : m)));
    const handleChanged = (msg) => {
      change(msg.chat_id, (shown) => amend(shown, msg));
      setChats((prev) => prev.map((c) => (c.last_message?.id === msg.id ? { ...c, last_message: { ...c.last_message, ...msg } } : c)));
    };
    // Unread counts and the line in the list may both depend on it.
    const handleRemoved = ({ id, chat_id: chatId }) => { change(chatId, (shown) => remove(shown, id)); fetchChatsAndMembers(); announceChange('chat'); };
    const handleRead = ({ chatId, userId: reader, at }) => setReads((prev) => ({ ...prev, [chatId]: withRead(prev[chatId], reader, at) }));

    // A group was made or changed, or this person was added to one or taken out of it.
    const handleChats = ({ chatId, gone }) => { if (gone) forgetChat(chatId); fetchChatsAndMembers(); announceChange('chat'); };

    socket.on('chats_changed', handleChats);
    socket.on('new_message', handleNewMsg);
    socket.on('message_task', handleTask);
    socket.on('poll_votes', handleVotes);
    socket.on('task_updated', handleTaskChanged);
    socket.on('task_deleted', handleTaskGone);
    socket.on('message_changed', handleChanged);
    socket.on('message_removed', handleRemoved);
    socket.on('chat_read', handleRead);
    socket.on('presence_update', handlePresence);
    socket.on('message_reaction_updated', handleReaction);

    return () => {
      socket.off('chats_changed', handleChats);
      socket.off('new_message', handleNewMsg);
      socket.off('message_task', handleTask);
      socket.off('poll_votes', handleVotes);
      socket.off('task_updated', handleTaskChanged);
      socket.off('task_deleted', handleTaskGone);
      socket.off('message_changed', handleChanged);
      socket.off('message_removed', handleRemoved);
      socket.off('chat_read', handleRead);
      socket.off('presence_update', handlePresence);
      socket.off('message_reaction_updated', handleReaction);
    };
  }, [socket, activeId, activeChat, chats, user, userId, change, fetchChatsAndMembers, markRead, forgetChat]);

  /* ── Reply, edit, delete ── */
  const draft = draftFor?.chatId === activeId ? draftFor : null;
  const startDraft = (kind, message) => {
    // An unfinished message comes back after an edit.
    const kept = draft?.kind === 'edit' ? draft.kept : inputText;
    setDraftFor({ chatId: activeId, kind, message, kept });
    setInputText(kind === 'edit' ? message.content : kept);
    stopTyping();
    setTimeout(() => { const field = inputRef.current; field?.focus(); field?.setSelectionRange(field.value.length, field.value.length); }, 0);
  };
  const endDraft = () => { if (draft?.kind === 'edit') setInputText(draft.kept); setDraftFor(null); };
  // People can be mentioned in channels. In a direct chat there is nobody else to call.
  const channelId = activeChat && activeChat.type !== 'DIRECT' ? activeId : null;
  const inside = activeChat?.member_ids; // of a group or project
  const people = useMemo(() => (channelId ? teamMembers : [])
    .filter((m) => m.user_id !== userId && (!inside || inside.includes(m.user_id)) && (m.status || 'ACTIVE') === 'ACTIVE' && m.profiles?.name?.trim())
    .map(({ user_id: id, profiles: { name, username, avatar_url } }) => ({ id, name: name.trim(), username, avatar_url }))
    .sort((a, b) => a.name.localeCompare(b.name)), [channelId, inside, teamMembers, userId]);
  const mention = useMentions({ people, text: inputText, setText: setInputText, field: inputRef });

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
    const mentions = mention.read(text, message.mentions || []);
    endDraft();
    if (text === message.content) return;
    change(chatId, (shown) => amend(shown, { ...message, content: text, mentions, edited_at: new Date().toISOString() }));
    try { await API.patch(`/companies/${companyId}/communication/messages/${message.id}`, { content: text, mentions: mentions.map((m) => m.id).join(',') }); } catch (err) { refused(err, chatId); }
  };
  const openTask = useCallback((id) => navigate('/tasks', { state: { openTask: id } }), [navigate]);
  // Shared tasks: who does them, and whether this person sees them in My work too.
  const myTeam = useMyTeam();
  const team = useMemo(() => ({
    person: (id) => teamMembers.find((m) => m.user_id === id)?.profiles,
    mayOpen: (task) => canManage || task.assigned_to === userId || myTeam.has(task.assigned_to),
    open: openTask,
  }), [teamMembers, canManage, userId, myTeam, openTask]);
  const act = async (action, message) => {
    const chatId = activeId;
    const url = `/companies/${companyId}/communication/messages/${message.id}`;
    setMenuId(null);
    if (action === 'reply' || action === 'edit') { startDraft(action, message); return; }
    if (action === 'pin' || action === 'unpin') { setPin(message.id, action === 'pin'); return; }
    if (action === 'task') { setTaskFrom(message); return; }
    if (action === 'openTask') { openTask(message.task_id); return; }
    if (action === 'retry') { retry(message.id); return; }
    if (action === 'discard') { drop(message.id); return; }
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
  /* ── Send ── */
  // Shown at once and sent after those before it (services/outbox.js).
  const send = (content, answered, file, { task, poll } = {}) => post({
    companyId,
    chatId: activeId,
    content,
    mentions: mention.read(content),
    reply: answered ? { id: answered.id, sender_id: answered.sender_id, name: answered.sender?.name || 'Team member', text: messageText(answered) } : null,
    file: file && { file: file.file, preview: file.preview, photo: file.photo, width: file.width, height: file.height, duration: file.duration, levels: file.levels },
    ...(task && { task: { id: task.id, title: task.title, status: task.status, deadline: task.deadline, assigned_to: task.assigned_to, stuck_reason: task.stuck_reason } }),
    ...(poll && { poll }),
  });
  const sendCard = (content, card) => {
    setAdding(null);
    send(content, draft?.kind === 'reply' ? draft.message : null, null, card);
    if (draft?.kind === 'reply') setDraftFor(null);
    setLine(null);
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

    // Each file is a message of its own. The text and the reply go with the first.
    const [first, ...others] = files.items;
    send(text, answered, first?.ready);
    others.forEach((item) => send('', null, item.ready));
    mention.reset();
    setLine(null); // answering means it was read
  };
  const handlePaste = (e) => {
    const pasted = [...(e.clipboardData?.files || [])];
    if (!pasted.length || draft?.kind === 'edit') return;
    e.preventDefault();
    files.add(pasted);
  };

  /* ── Voice ── */
  const voice = useVoice((problem) => toast.error(problem));
  const cancelVoice = voice.cancel;
  useEffect(() => cancelVoice, [activeId, cancelVoice]); // it belongs to the conversation it was started in
  const sendVoice = async () => {
    const answered = draft?.message;
    const recorded = await voice.finish();
    if (!recorded) { toast('That was too short. Tap the microphone, speak, then send.'); return; }
    setDraftFor(null);
    send('', answered, recorded);
    setLine(null);
  };

  const canSend = Boolean(activeChat) && (draft?.kind === 'edit' ? Boolean(inputText.trim()) : !files.waiting && Boolean(inputText.trim() || files.items.length));

  const handleKeyDown = (e) => {
    if (mention.onKey(e)) return;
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
    } catch { toast.error('Could not open that chat. Try again.'); }
  };

  /* ── Polls ── */
  const vote = async (message, option) => {
    const chatId = message.chat_id;
    const show = (votes) => change(chatId, (shown) => shown.map((m) => (m.id === message.id && m.poll ? { ...m, poll: { ...m.poll, votes } } : m)));
    show([...(message.poll.votes || []).filter((v) => v.user_id !== userId), ...(option === null ? [] : [{ user_id: userId, option }])]);
    try {
      const { data } = await API.put(`/companies/${companyId}/communication/messages/${message.id}/vote`, { option });
      show(data.votes);
    } catch (err) { refused(err, chatId); }
  };

  /* ── Reaction ── */
  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/messages/${messageId}/reactions`, { emoji });
      if (res.data.success) { change(activeId, (shown) => shown.map(m => (m.id === messageId ? { ...m, reactions: res.data.reactions } : m))); }
    } catch { console.error('Reaction error'); }
  };

  // The list shows what is still waiting to be sent.
  const listed = chats.map((c) => {
    const mine = queued[c.id]?.at(-1);
    return mine && withUnsent(c.last_message ? [c.last_message] : [], [mine]).at(-1) === mine ? { ...c, last_message: mine } : c;
  });
  // The conversation is only drawn again when something in it changed, not on every key pressed.
  const { before: olderBefore, loading: olderLoading, failed: olderFailed } = older[activeId] || {};
  const olderHere = useMemo(() => ({ more: Boolean(olderBefore), loading: Boolean(olderLoading), failed: Boolean(olderFailed) }), [olderBefore, olderLoading, olderFailed]);
  const latest = useRef({});
  useEffect(() => { latest.current = { vote, react: handleToggleReaction, retry: () => { setThreadFailed(false); fetchMessages(activeId, { opening: true }); } }; });
  const actions = useMemo(() => ({
    menu: (message) => setMenuId(message.id),
    react: (...args) => latest.current.react(...args),
    vote: (...args) => latest.current.vote(...args),
    retry: () => latest.current.retry(),
  }), []);

  const openFound = (message) => {
    const chat = chats.find((c) => c.id === message.chat_id);
    if (!chat) { fetchChatsAndMembers(); return; }
    setTarget({ chatId: chat.id, id: message.id, at: message.created_at });
    openChat(chat);
  };
  const found = <MessageResults search={search} chats={chats} me={userId} onOpen={openFound} />;

  // The field is as high as what is written in it, up to its limit.
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = 'auto';
    if (inputText) field.style.height = `${field.scrollHeight}px`;
  }, [inputText, activeId, voice.state]);

  // How much of the conversation the two bars cover, for Thread.jsx. They grow with a pin, a reply, files and long text.
  const room = useRef(null);
  const shownRoom = !isPhone || Boolean(activeChat);
  useLayoutEffect(() => {
    const el = room.current;
    if (!shownRoom || !el) return undefined;
    const measure = () => ['top', 'bottom'].forEach((side) => el.style.setProperty(`--chat-${side}`, `${el.querySelector(`[data-bar=${side}]`).offsetHeight}px`));
    measure();
    const observer = new ResizeObserver(measure);
    el.querySelectorAll('[data-bar]').forEach((bar) => observer.observe(bar));
    return () => observer.disconnect();
  }, [shownRoom]);

  const isDirect = activeChat?.type === 'DIRECT';
  const isNews = activeChat?.type === 'ANNOUNCEMENT';
  const partner = isDirect ? teamMembers.find((m) => m.user_id === activeChat.recipient_user_id)?.profiles : null;
  const colleagues = teamMembers.filter((m) => (m.status || 'ACTIVE') === 'ACTIVE');
  const present = activeChat?.member_ids ? colleagues.filter((m) => activeChat.member_ids.includes(m.user_id)) : colleagues;
  const online = present.filter((m) => onlineUserIds.has(m.user_id)).length;
  // Under the name of the chat. Of the people online, one is always the reader.
  const about = !activeChat ? 'Choose a conversation'
    : lost ? 'Connecting. Messages may take a few seconds.'
    : isDirect ? (onlineUserIds.has(activeChat.recipient_user_id) ? 'Online' : 'Only the two of you')
    : `${isNews ? 'Company news, ' : activeChat.type === 'PROJECT' ? 'Project, ' : ''}${present.length} ${present.length === 1 ? 'person' : 'people'}${online > 1 ? `, ${online} online` : ''}`;
  const seen = reads[activeId];
  const mayPin = isDirect || pinsAndPolls;
  const mayWrite = !isNews || writesNews;
  const menuMessage = messages.find((m) => m.id === menuId);
  const nameOf = (id) => teamMembers.find((m) => m.user_id === id)?.profiles?.name || 'Team member';

  /* ─── RENDER ─────────────────────────────────────────────────── */
  return (
    <div className="relative flex h-full overflow-hidden">
      {(!isPhone || !activeChat) && (
        <ConversationList
          state={listState}
          chats={listed}
          members={teamMembers.filter((m) => m.user_id !== user?.id)}
          me={user?.id}
          company={activeCompany}
          activeId={isPhone ? null : activeId}
          online={onlineUserIds}
          typing={typing}
          muted={muted}
          query={query}
          onQuery={setQuery}
          results={found}
          onOpen={openChat}
          onOpenPerson={handleOpenDM}
          onNewGroup={makesGroups ? () => setGroupView('new') : null}
          writesNews={writesNews}
          onRetry={() => { setListState('loading'); fetchChatsAndMembers(); }}
        />
      )}

      {/* Thread */}
      {(!isPhone || activeChat) && <section ref={room} className="relative min-w-0 flex-1 overflow-hidden bg-canvas [--chat-bottom:5rem] [--chat-top:4rem]">
        {/* The header and the message field lie over the conversation, which passes behind them. */}
        <div data-bar="top" className="ws-glass absolute inset-x-0 top-0 z-10 border-b border-line">
        <header className="flex h-16 items-center gap-3 px-4">
          <button type="button" onClick={closeChat} className="-ml-3 -mr-2 flex h-12 w-10 items-center justify-center text-fg active:opacity-50 lg:hidden" aria-label="Back to conversations">
            <ChevronLeft className="h-6 w-6" />
          </button>
          {activeChat && <ChatFace chat={activeChat} company={activeCompany} person={partner} online={onlineUserIds.has(activeChat.recipient_user_id)} size="md" />}
          <div className="relative min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold leading-tight text-fg">{activeChat?.name || 'Chat'}</h1>
            <p className="mt-0.5 truncate text-xs leading-tight text-fg-3">{about}</p>
            {activeChat?.type === 'GROUP' && <button type="button" onClick={() => setGroupView('info')} aria-label="About this group" className="absolute -inset-y-2 inset-x-0 rounded-lg" />}
            {activeChat?.type === 'PROJECT' && <Link to={`/projects/${activeChat.project_id}`} aria-label="Open the project" className="absolute -inset-y-2 inset-x-0 rounded-lg" />}
          </div>
          {activeChat && <MuteButton key={activeId} companyId={companyId} chatId={activeId} direct={isDirect} until={muted(activeId)} />}
        </header>

        <Pinned
          key={activeId}
          pins={pins}
          me={userId}
          mayPin={mayPin}
          onGo={(message) => setTarget({ chatId: activeId, id: message.id, at: message.created_at })}
          onUnpin={(message) => setPin(message.id, false)}
        />
        </div>

        <Thread
          chatId={activeId}
          direct={isDirect}
          mayWrite={mayWrite}
          messages={messages}
          me={userId}
          seen={seen}
          pinned={pinnedIds}
          newFrom={line && line.chatId === activeId ? line.id : null}
          loading={loadingThread}
          failed={threadFailed}
          older={olderHere}
          target={target?.chatId === activeId && caughtUp === activeId ? target : null}
          onArrived={arrived}
          onOlder={loadOlder}
          onRetry={actions.retry}
          onMenu={actions.menu}
          onReact={actions.react}
          onOpenPhoto={setPhoto}
          onOpenTask={canManage ? openTask : null}
          onVote={actions.vote}
          team={team}
        />

        <div data-bar="bottom" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-canvas to-transparent px-2.5 pb-2.5 pt-1 *:pointer-events-auto sm:px-4 sm:pb-4">
        <div className="w-fit empty:hidden" aria-live="polite">
          <TypingBubble names={typing[activeId] || []} />
        </div>
        {!mayWrite ? <p className="ws-glass rounded-[26px] border border-line px-4 py-3.5 text-center text-sm text-fg-2">You can read here, not write.</p> : (
        <form onSubmit={handleSendMessage} className="ws-glass relative rounded-[26px] border border-line-strong shadow-[0_4px_20px_rgb(0_0_0/0.08)] transition-colors focus-within:border-fg-3">
          <MentionList people={mention.list} active={mention.active} onPick={mention.pick} />
          {draft && (
            <div className="mx-4 mt-3 flex items-center gap-2 border-l-2 border-accent-text pl-3">
              <p className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-fg-2">{draft.kind === 'edit' ? 'Editing your message' : `Replying to ${draft.message.sender_id === userId ? 'yourself' : draft.message.sender?.name || 'Team member'}`}</span>
                <span className="block truncate text-xs text-fg-3">{messageText(draft.message)}</span>
              </p>
              <button type="button" onClick={endDraft} aria-label={draft.kind === 'edit' ? 'Stop editing' : 'Remove the reply'} className="flex h-10 w-10 shrink-0 items-center justify-center text-fg-3 hover:text-fg"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          )}
          {draft?.kind !== 'edit' && <ChosenFiles items={files.items} onDrop={files.drop} />}
          {voice.state !== 'idle' ? <VoiceRecorder voice={voice} onSend={sendVoice} /> : (
          <div className="flex items-end gap-1 p-1.5">
            {draft?.kind !== 'edit' && (
              <button type="button" onClick={() => setAdding('menu')} disabled={!activeChat} aria-label="Add to the message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-fg-2 hover:bg-fg/5 hover:text-fg disabled:opacity-50">
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              aria-label="Message"
              value={inputText}
              disabled={!activeChat}
              aria-autocomplete="list"
              aria-controls={mention.list.length ? MENTION_LIST : undefined}
              aria-activedescendant={mention.list.length ? mentionOption(mention.list[mention.active]) : undefined}
              onSelect={mention.onCaret}
              onChange={(e) => { setInputText(e.target.value); mention.onCaret(e); if (draft?.kind !== 'edit') type(e.target.value); }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={isNews ? 'Write to everyone' : activeChat ? `Message ${activeChat.type !== 'COMPANY' ? activeChat.name || 'member' : `#${activeChat.name || 'chat'}`}` : 'Choose a conversation first'}
              className="scrollbar-thin max-h-32 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-sm leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none focus-visible:!outline-none"
            />
            {activeChat && !inputText.trim() && !files.items.length && draft?.kind !== 'edit' && canRecord() ? (
              <button type="button" onClick={voice.start} aria-label="Record a voice message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-fg-2 hover:bg-fg/5 hover:text-fg">
                <Mic className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
            <button type="submit" aria-label={draft?.kind === 'edit' ? 'Save changes' : 'Send message'} disabled={!canSend} className="ws-btn-primary !h-10 !w-10 shrink-0 !rounded-full !p-0">
              {draft?.kind === 'edit' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            </button>
            )}
          </div>
          )}
        </form>
        )}
        </div>
      </section>}

      <MessageMenu
        msg={menuMessage}
        me={userId}
        direct={isDirect}
        viewers={menuMessage ? seenBy(seen, menuMessage).map(nameOf) : []}
        members={seen?.members || 0}
        makesTasks={mayAll('TASKS_GIVE')}
        mayWrite={mayWrite}
        pin={!mayPin ? null : pinnedIds.has(menuId) ? 'unpin' : 'pin'}
        onReact={(emoji) => { setMenuId(null); handleToggleReaction(menuId, emoji); }}
        onAction={(action) => act(action, menuMessage)}
        onClose={() => setMenuId(null)}
      />
      {groupView === 'new' && (
        <NewGroup
          companyId={companyId}
          people={workspace.people?.filter((p) => p.id !== userId) ?? null}
          departments={workspace.departments}
          failed={workspace.failed}
          onClose={() => setGroupView(null)}
          onMade={(chat) => { keepChat(chat); openChat(chat); }}
        />
      )}
      {groupView === 'info' && activeChat?.type === 'GROUP' && (
        <GroupInfo
          key={activeId}
          chat={activeChat}
          companyId={companyId}
          me={userId}
          people={workspace.people}
          departments={workspace.departments}
          failed={workspace.failed}
          canManage={makesGroups}
          onChanged={keepChat}
          onGone={() => { setGroupView(null); if (isPhone) closeChat(); forgetChat(activeId); fetchChatsAndMembers(); announceChange('chat'); }}
          onClose={() => setGroupView(null)}
        />
      )}
      {adding === 'menu' && <AddMenu polls={pinsAndPolls && !isDirect} onClose={() => setAdding(null)} onPick={(kind) => { if (kind === 'files') { setAdding(null); chooseFiles(files.add); } else setAdding(kind); }} />}
      {adding === 'task' && <ShareTask companyId={companyId} chatName={isDirect ? 'this chat' : activeChat.name} onPick={(task) => sendCard(task.title, { task })} onClose={() => setAdding(null)} />}
      {adding === 'poll' && <NewPoll onSend={(question, options) => sendCard(question, { poll: { options } })} onClose={() => setAdding(null)} />}
      {taskFrom && (
        <MakeTask
          message={taskFrom}
          people={colleagues}
          company={activeCompany}
          onClose={() => setTaskFrom(null)}
          onMade={(taskId) => change(taskFrom.chat_id, (shown) => shown.map((m) => (m.id === taskFrom.id ? { ...m, task_id: taskId } : m)))}
          onTaken={() => fetchMessages(taskFrom.chat_id)}
        />
      )}
      <PhotoView msg={photo} me={userId} onClose={closePhoto} />
    </div>
  );
}
