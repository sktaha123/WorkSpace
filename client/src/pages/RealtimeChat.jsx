import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { MessageSquare, Send, Hash, User, Circle, Smile, Plus, Users, ArrowLeft } from 'lucide-react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

const EMOJI_OPTIONS = ['👍', '❤️', '🎉', '🔥', '🚀', '😂'];

function formatDateSeparator(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  if (isToday) return 'Today';
  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function groupMessagesByDate(messages) {
  const groups = [];
  let currentDate = null;

  messages.forEach((msg) => {
    const msgDate = msg.createdAt || msg.created_at ? new Date(msg.createdAt || msg.created_at).toDateString() : 'Unknown';
    if (msgDate !== currentDate) {
      currentDate = msgDate;
      groups.push({
        type: 'date',
        dateLabel: formatDateSeparator(msg.createdAt || msg.created_at),
        id: `date-${msgDate}-${msg.id}`,
      });
    }
    groups.push({ type: 'message', data: msg, id: msg.id });
  });

  return groups;
}

export default function RealtimeChat() {
  const { activeCompany, user } = useAuth();
  const [chats, setChats] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [showChannelList, setShowChannelList] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [activeReactionMsgId, setActiveReactionMsgId] = useState(null);

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Initialize Socket.IO connection
  useEffect(() => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const socketClient = io(backendUrl, {
      withCredentials: true,
    });
    setSocket(socketClient);

    return () => {
      socketClient.disconnect();
    };
  }, []);

  // Announce presence when user & active company are available
  useEffect(() => {
    if (socket && user && activeCompany) {
      socket.emit('user_online', {
        userId: user.id,
        companyId: activeCompany.id,
        username: user.name || user.username,
      });
    }
  }, [socket, user, activeCompany]);

  const fetchChatsAndMembers = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [chatRes, compRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}/communication/chats`),
        API.get(`/companies/${activeCompany.id}`),
      ]);

      if (chatRes.data.success && chatRes.data.chats) {
        setChats(chatRes.data.chats);
        if (!activeChat && chatRes.data.chats.length > 0) {
          setActiveChat(chatRes.data.chats[0]);
        }
      }

      if (compRes.data.success) {
        setTeamMembers(compRes.data.company?.company_members || []);
      }
    } catch (err) {
      console.error('Error fetching chat data:', err);
    }
  }, [activeCompany, activeChat]);

  useEffect(() => {
    fetchChatsAndMembers();
  }, [fetchChatsAndMembers]);

  const scrollToBottom = (smooth = true) => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }, 50);
  };

  const fetchMessages = useCallback(async (chatId) => {
    if (!activeCompany || !chatId) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/communication/chats/${chatId}/messages`);
      if (res.data.success) {
        setMessages(res.data.messages || []);
        scrollToBottom(false);
      }
    } catch (err) {
      console.error('Error loading messages:', err);
    }
  }, [activeCompany]);

  useEffect(() => {
    if (activeChat) {
      fetchMessages(activeChat.id);
      if (socket) {
        socket.emit('join_chat', activeChat.id);
      }
    }
  }, [activeChat, socket, fetchMessages]);

  // Listen to socket events
  useEffect(() => {
    if (!socket) return;

    const handleNewMsg = (msg) => {
      if (activeChat && (msg.chat_id === activeChat.id || msg.chatId === activeChat.id)) {
        setMessages(prev => [...prev, msg]);
        scrollToBottom(true);
      }
    };

    const handleUserTyping = ({ chatId, username }) => {
      if (activeChat && chatId === activeChat.id && username !== user?.username && username !== user?.name) {
        setTypingUsers(prev => new Set(prev).add(username));
      }
    };

    const handleUserStopTyping = ({ chatId, username }) => {
      if (activeChat && chatId === activeChat.id) {
        setTypingUsers(prev => {
          const next = new Set(prev);
          next.delete(username);
          return next;
        });
      }
    };

    const handlePresenceUpdate = ({ onlineUserIds: ids }) => {
      setOnlineUserIds(new Set(ids || []));
    };

    const handleReactionUpdate = ({ messageId, reactions }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions } : m));
    };

    socket.on('new_message', handleNewMsg);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);
    socket.on('presence_update', handlePresenceUpdate);
    socket.on('message_reaction_updated', handleReactionUpdate);

    return () => {
      socket.off('new_message', handleNewMsg);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
      socket.off('presence_update', handlePresenceUpdate);
      socket.off('message_reaction_updated', handleReactionUpdate);
    };
  }, [socket, activeChat, user]);

  const handleInputChange = (e) => {
    setInputText(e.target.value);

    if (socket && activeChat) {
      socket.emit('typing', { chatId: activeChat.id, username: user?.name || user?.username });

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stop_typing', { chatId: activeChat.id, username: user?.name || user?.username });
      }, 2000);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeChat) return;

    const text = inputText.trim();
    setInputText('');

    if (socket && activeChat) {
      socket.emit('stop_typing', { chatId: activeChat.id, username: user?.name || user?.username });
    }

    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/chats/${activeChat.id}/messages`, {
        content: text,
      });

      if (res.data.success && res.data.message) {
        setMessages(prev => [...prev, res.data.message]);
        scrollToBottom(true);
      }
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  const handleOpenDM = async (memberUserId, memberName) => {
    if (memberUserId === user?.id) return;
    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/dm`, {
        targetUserId: memberUserId,
      });

      if (res.data.success && res.data.chat) {
        const dmChat = { ...res.data.chat, name: memberName };
        setChats(prev => {
          if (prev.some(c => c.id === dmChat.id)) return prev;
          return [...prev, dmChat];
        });
        setActiveChat(dmChat);
        setShowChannelList(false);
      }
    } catch (err) {
      console.error('Open DM error:', err);
      toast.error('Could not start direct message.');
    }
  };

  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/messages/${messageId}/reactions`, { emoji });
      if (res.data.success) {
        setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions: res.data.reactions } : m));
        setActiveReactionMsgId(null);
      }
    } catch (err) {
      console.error('Reaction error:', err);
    }
  };

  const channelChats = chats.filter(c => c.type !== 'DIRECT');
  const dmChats = chats.filter(c => c.type === 'DIRECT');

  const groupedItems = groupMessagesByDate(messages);
  const typingArray = Array.from(typingUsers);

  return (
    <div className="h-[calc(100vh-100px)] ws-card flex flex-col md:flex-row overflow-hidden animate-fade-in border border-slate-200/80">
      {/* Sidebar: Channels & Direct Messages */}
      <div className={`w-full md:w-64 p-4 space-y-5 shrink-0 bg-slate-50/80 border-r border-slate-200/80 flex flex-col ${
        showChannelList || !activeChat ? 'block' : 'hidden md:flex'
      }`}>
        
        {/* Channels Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-[11px] text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[#3f6212]" />
              <span>Channels</span>
            </h3>
            <span className="ws-badge ws-badge-neon text-[9px]">{channelChats.length}</span>
          </div>

          <div className="space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
            {channelChats.map((c) => {
              const isActive = activeChat?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setActiveChat(c);
                    setShowChannelList(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{c.name || 'general'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Direct Messages Section */}
        <div className="space-y-2 flex-1 overflow-y-auto scrollbar-thin pt-2 border-t border-slate-200/60">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-[11px] text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              <span>Direct Messages</span>
            </h3>
          </div>

          <div className="space-y-1">
            {teamMembers.filter(m => m.user_id !== user?.id).map((m) => {
              const prof = m.profiles || {};
              const isOnline = onlineUserIds.has(m.user_id);
              const dmChat = dmChats.find(c => c.recipient_user_id === m.user_id);
              const isActive = activeChat?.id === dmChat?.id;

              return (
                <button
                  key={m.user_id}
                  onClick={() => handleOpenDM(m.user_id, prof.name || 'Member')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-slate-900 text-white font-bold'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <div className="relative shrink-0">
                      <div className="w-5 h-5 rounded-full bg-slate-800 text-white font-bold text-[9px] flex items-center justify-center overflow-hidden">
                        {prof.avatar_url ? (
                          <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          prof.name?.charAt(0)?.toUpperCase() || 'U'
                        )}
                      </div>
                      <span className={`w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 ring-1 ring-white ${
                        isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                      }`} />
                    </div>
                    <span className="truncate">{prof.name || 'Team Member'}</span>
                  </div>
                  {isOnline && <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">Online</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Chat Window */}
      <div className={`flex-1 flex-col justify-between bg-white overflow-hidden min-w-0 ${
        !showChannelList || activeChat ? 'flex' : 'hidden md:flex'
      }`}>
        {/* Header */}
        <div className="p-3.5 px-4 flex items-center justify-between border-b border-slate-100 bg-white/90 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowChannelList(true)}
              className="md:hidden p-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Channels</span>
            </button>
            <div>
              <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                {activeChat?.type === 'DIRECT' ? <User className="w-4 h-4 text-blue-600" /> : <Hash className="w-4 h-4 text-[#3f6212]" />}
                {activeChat?.name || 'Workspace Chat'}
              </h4>
              <p className="text-[11px] text-slate-400 font-medium">Real-time team collaboration</p>
            </div>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 bg-slate-50/40 scrollbar-thin">
          {groupedItems.map((item) => {
            if (item.type === 'date') {
              return (
                <div key={item.id} className="flex items-center gap-3 my-4">
                  <div className="flex-1 h-px bg-slate-200/80" />
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest bg-slate-100 px-3 py-1 rounded-full border border-slate-200/60">
                    {item.dateLabel}
                  </span>
                  <div className="flex-1 h-px bg-slate-200/80" />
                </div>
              );
            }

            const msg = item.data;
            const isMe = msg.senderId === user?.id || msg.sender_id === user?.id;
            const sender = msg.sender || msg.profiles || {};
            const reactions = msg.reactions || [];

            return (
              <div key={item.id} className={`group relative flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 overflow-hidden ${
                  isMe ? 'bg-slate-900 text-white' : 'bg-white text-slate-900 border border-slate-200 shadow-2xs'
                }`}>
                  {sender.avatar_url ? (
                    <img src={sender.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    sender.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                  )}
                </div>

                <div className="space-y-1 max-w-sm sm:max-w-md">
                  <div className={`p-3.5 rounded-2xl text-xs sm:text-sm shadow-2xs ${
                    isMe
                      ? 'bg-[#a3e635] text-slate-950 font-medium rounded-tr-xs'
                      : 'bg-white text-slate-900 border border-slate-200/80 rounded-tl-xs'
                  }`}>
                    <p className="text-[11px] font-extrabold mb-1 opacity-85">
                      {sender.name || 'Team Member'}
                    </p>
                    <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                    <span className="text-[10px] block text-right mt-1.5 font-mono opacity-70">
                      {msg.created_at || msg.createdAt
                        ? new Date(msg.created_at || msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : ''}
                    </span>
                  </div>

                  {/* Reaction Pills */}
                  {reactions.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap pt-0.5">
                      {reactions.map((r, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleToggleReaction(msg.id, r.emoji)}
                          className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs flex items-center gap-1"
                        >
                          <span>{r.emoji}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Reaction Picker Button */}
                <div className={`opacity-0 group-hover:opacity-100 transition-opacity absolute top-0 ${isMe ? 'left-0 -translate-x-full pr-2' : 'right-0 translate-x-full pl-2'}`}>
                  <button
                    onClick={() => setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id)}
                    className="p-1 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 shadow-sm"
                    title="Add reaction"
                  >
                    <Smile className="w-3.5 h-3.5" />
                  </button>

                  {activeReactionMsgId === msg.id && (
                    <div className="absolute z-30 top-6 bg-white border border-slate-200 rounded-xl p-1.5 shadow-xl flex items-center gap-1 animate-scale-in">
                      {EMOJI_OPTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          onClick={() => handleToggleReaction(msg.id, emoji)}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-sm transition"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            );
          })}

          {/* Typing Indicator */}
          {typingArray.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium animate-pulse italic">
              <Circle className="w-2 h-2 fill-current text-[#3f6212]" />
              <span>{typingArray.join(', ')} {typingArray.length === 1 ? 'is' : 'are'} typing...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSendMessage} className="p-3.5 px-4 flex items-center gap-3 border-t border-slate-100 bg-white shrink-0">
          <input
            type="text"
            value={inputText}
            onChange={handleInputChange}
            className="ws-input flex-1 text-xs sm:text-sm"
            placeholder={`Message #${activeChat?.name || 'chat'}...`}
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="ws-btn-primary py-2.5 px-4 rounded-2xl shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
