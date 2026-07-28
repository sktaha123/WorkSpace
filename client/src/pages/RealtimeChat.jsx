import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { MessageSquare, Send } from 'lucide-react';
import { io } from 'socket.io-client';

export default function RealtimeChat() {
  const { activeCompany, user } = useAuth();
  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [showChannelList, setShowChannelList] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const socketClient = io(backendUrl, {
      withCredentials: true
    });
    setSocket(socketClient);

    return () => socketClient.disconnect();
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

  const fetchMessages = useCallback(async (chatId) => {
    if (!activeCompany || !chatId) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/communication/chats/${chatId}/messages`);
      if (res.data.success) {
        setMessages(res.data.messages || []);
        scrollToBottom();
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

  useEffect(() => {
    if (socket) {
      const handleNewMsg = (msg) => {
        if (activeChat && msg.chatId === activeChat.id) {
          setMessages((prev) => [...prev, msg]);
          scrollToBottom();
        }
      };
      socket.on('new_message', handleNewMsg);
      return () => socket.off('new_message', handleNewMsg);
    }
  }, [socket, activeChat]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeChat) return;

    try {
      const res = await API.post(`/companies/${activeCompany.id}/communication/chats/${activeChat.id}/messages`, {
        content: inputText
      });

      if (res.data.success) {
        setInputText('');
      }
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  return (
    <div className="h-[calc(100vh-8.5rem)] ws-card flex flex-col md:flex-row overflow-hidden animate-fade-in">
      {/* Channels Sidebar */}
      <div className={`w-full md:w-64 p-4 space-y-4 shrink-0 bg-slate-50 border-r border-slate-200/80 ${showChannelList ? 'block' : 'hidden md:block'}`}>
        <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#3f6212]" />
          <span>Channels</span>
        </h3>
        <div className="space-y-1">
          {chats.map((c) => {
            const isActive = activeChat?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setActiveChat(c);
                  setShowChannelList(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all ${
                  isActive ? 'bg-[#a3e635] text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                # {c.name || 'General'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col justify-between bg-white">
        {/* Chat Header */}
        <div className="p-4 flex items-center justify-between border-b border-slate-100 bg-white">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowChannelList((v) => !v)}
              className="md:hidden p-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
            >
              # Channels
            </button>
            <div>
              <h4 className="font-extrabold text-sm text-slate-900">
                # {activeChat?.name || 'Workspace Chat'}
              </h4>
              <p className="text-xs text-slate-400 font-medium">Real-time team messages</p>
            </div>
          </div>
        </div>

        {/* Message Log */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-slate-50/50">
          {messages.map((msg) => {
            const isMe = msg.senderId === user?.id;
            const sender = msg.sender || msg.profiles || {};
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  isMe ? 'bg-slate-900 text-white' : 'bg-white text-slate-900 border border-slate-200'
                }`}>
                  {sender.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className={`p-3.5 rounded-2xl max-w-md text-xs sm:text-sm shadow-2xs ${
                  isMe ? 'bg-[#a3e635] text-slate-950 font-medium rounded-tr-none' : 'bg-white text-slate-900 border border-slate-200/80 rounded-tl-none'
                }`}>
                  <p className="text-[11px] font-extrabold mb-1 opacity-80">
                    {sender.name || 'Team Member'}
                  </p>
                  <p className="leading-relaxed">{msg.content}</p>
                  <span className="text-[10px] block text-right mt-1 font-mono opacity-70">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSendMessage}
          className="p-3.5 flex items-center gap-3 border-t border-slate-100 bg-white"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="ws-input flex-1 text-xs sm:text-sm"
            placeholder="Type your message..."
          />
          <button
            type="submit"
            className="ws-btn-primary py-2.5 px-4 rounded-2xl shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
