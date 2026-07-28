import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { MessageSquare, Send, Hash, User, Circle } from 'lucide-react';
import { io } from 'socket.io-client';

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
    const msgDate = msg.createdAt ? new Date(msg.createdAt).toDateString() : 'Unknown';
    if (msgDate !== currentDate) {
      currentDate = msgDate;
      groups.push({
        type: 'date',
        dateLabel: formatDateSeparator(msg.createdAt),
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
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [showChannelList, setShowChannelList] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Set());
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

  const fetchChats = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/communication/chats`);
      if (res.data.success && res.data.chats?.length > 0) {
        setChats(res.data.chats);
        setActiveChat(res.data.chats[0]);
      }
    } catch (err) {
      console.error('Error fetching chats:', err);
    }
  }, [activeCompany]);

  useEffect(() => {
    fetchChats();
  }, [fetchChats]);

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
      if (activeChat && msg.chatId === activeChat.id) {
        setMessages(prev => [...prev, msg]);
        scrollToBottom(true);
      }
    };

    const handleUserTyping = ({ chatId, username }) => {
      if (activeChat && chatId === activeChat.id && username !== user?.username) {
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

    socket.on('new_message', handleNewMsg);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);

    return () => {
      socket.off('new_message', handleNewMsg);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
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

  const groupedItems = groupMessagesByDate(messages);
  const typingArray = Array.from(typingUsers);

  return (
    <div className="h-[calc(100vh-100px)] ws-card flex flex-col md:flex-row overflow-hidden animate-fade-in border border-slate-200/80">
      {/* Channels Sidebar */}
      <div className={`w-full md:w-64 p-4 space-y-4 shrink-0 bg-slate-50/80 border-r border-slate-200/80 flex flex-col ${showChannelList ? 'block' : 'hidden md:flex'}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#3f6212]" />
            <span>Channels</span>
          </h3>
          <span className="ws-badge ws-badge-neon text-[9px]">{chats.length}</span>
        </div>

        <div className="space-y-1 flex-1 overflow-y-auto scrollbar-thin">
          {chats.map((c) => {
            const isActive = activeChat?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setActiveChat(c);
                  setShowChannelList(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                <Hash className="w-4 h-4 shrink-0 opacity-70" />
                <span className="truncate">{c.name || 'general'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chat Window */}
      <div className="flex-1 flex flex-col justify-between bg-white overflow-hidden min-w-0">
        {/* Header */}
        <div className="p-3.5 px-5 flex items-center justify-between border-b border-slate-100 bg-white/90 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowChannelList(v => !v)}
              className="md:hidden p-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
            >
              # Channels
            </button>
            <div>
              <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-[#3f6212]" />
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

            return (
              <div key={item.id} className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 overflow-hidden ${
                  isMe ? 'bg-slate-900 text-white' : 'bg-white text-slate-900 border border-slate-200 shadow-2xs'
                }`}>
                  {sender.avatar_url ? (
                    <img src={sender.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    sender.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                  )}
                </div>

                <div className={`p-3.5 rounded-2xl max-w-sm sm:max-w-md text-xs sm:text-sm shadow-2xs ${
                  isMe
                    ? 'bg-[#a3e635] text-slate-950 font-medium rounded-tr-xs'
                    : 'bg-white text-slate-900 border border-slate-200/80 rounded-tl-xs'
                }`}>
                  <p className="text-[11px] font-extrabold mb-1 opacity-85">
                    {sender.name || 'Team Member'}
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                  <span className="text-[10px] block text-right mt-1.5 font-mono opacity-70">
                    {msg.createdAt
                      ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : ''}
                  </span>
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
