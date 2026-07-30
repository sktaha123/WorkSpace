import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Bell, Search, Menu, Check, X, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CommandPalette from './CommandPalette';
import API from '../services/api';
import toast from 'react-hot-toast';

export default function Navbar({ onMobileMenuToggle }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [myInvites, setMyInvites] = useState([]);
  const [respondingTo, setRespondingTo] = useState(null);
  const notifRef = useRef(null);

  const fetchNotificationsAndInvites = useCallback(async () => {
    try {
      const invRes = await API.get('/companies/my-invites');
      if (invRes.data.success) setMyInvites(invRes.data.invitations || []);
    } catch {
      // Silently fail — non-critical
    }
  }, []);

  useEffect(() => {
    fetchNotificationsAndInvites();
    const interval = setInterval(fetchNotificationsAndInvites, 30000);
    return () => clearInterval(interval);
  }, [fetchNotificationsAndInvites]);

  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setIsNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleRespondInvite = async (token, action, inviteId) => {
    setRespondingTo(inviteId);
    try {
      const res = await API.post('/companies/invitations/respond', { token, action });
      if (res.data.success) {
        toast.success(action === 'ACCEPT' ? '🎉 Joined workspace!' : 'Invitation declined.');
        setMyInvites(prev => prev.filter(inv => inv.id !== inviteId));
        if (action === 'ACCEPT') {
          window.location.reload();
        }
      }
    } catch (err) {
      console.error('Invite response error:', err);
      toast.error(err.response?.data?.message || 'Failed to respond to invite.');
    } finally {
      setRespondingTo(null);
    }
  };

  const totalUnread = myInvites.length;

  return (
    <>
      <header className="h-16 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0 bg-white/80 backdrop-blur-md border-b border-slate-200/60">
        {/* Left: Mobile Menu Toggle & SVG Logo Placeholder */}
        <div className="flex items-center space-x-3">
          <button
            onClick={onMobileMenuToggle}
            className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            aria-label="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* LOGO PLACEHOLDER — Replace the SVG below with your custom logo SVG */}
          <div
            onClick={() => navigate('/dashboard')}
            className="flex items-center cursor-pointer hover:opacity-85 transition-opacity"
            title="Home"
          >
            {/* ── CUSTOM SVG LOGO PLACEHOLDER START ── */}
            <svg
              className="w-9 h-9 text-[#09090b]"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect width="40" height="40" rx="12" fill="#a3e635" />
              <path
                d="M12 14L17 26L20 19L23 26L28 14"
                stroke="#09090b"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {/* ── CUSTOM SVG LOGO PLACEHOLDER END ── */}
          </div>
        </div>

        {/* Center: Search */}
        <div className="flex-1 max-w-sm mx-4 hidden md:block">
          <div
            onClick={() => setIsCommandOpen(true)}
            className="relative cursor-pointer group flex items-center bg-slate-100/80 hover:bg-slate-200/60 border border-slate-200/70 rounded-full px-3.5 py-1.5 transition-all text-xs"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 mr-2 shrink-0" />
            <span className="text-slate-400 font-medium truncate">Search workspace...</span>
            <kbd className="ml-auto text-[9px] bg-white border border-slate-200 text-slate-400 font-bold px-1.5 py-0.5 rounded shadow-2xs">⌘K</kbd>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2">
          {/* Mobile Search Icon */}
          <button
            onClick={() => setIsCommandOpen(true)}
            className="md:hidden p-2 rounded-full hover:bg-slate-100 text-slate-600 transition"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotificationOpen((v) => !v)}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 text-slate-700 transition relative"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {totalUnread > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#a3e635] ring-2 ring-white" />
              )}
            </button>

            {/* Notification Popover */}
            {isNotificationOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-2xl p-4 shadow-xl border border-slate-200/80 z-50 animate-fade-in">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-3">
                  <span className="text-xs font-extrabold text-slate-900">Notifications</span>
                  {totalUnread > 0 && (
                    <span className="text-[9px] font-bold text-[#3f6212] bg-[#a3e635]/20 px-2 py-0.5 rounded-full">
                      {totalUnread} New
                    </span>
                  )}
                </div>

                {myInvites.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Workspace Invites
                    </p>
                    {myInvites.map((inv) => (
                      <div key={inv.id} className="p-3 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/30 space-y-2">
                        <div className="flex items-start gap-2">
                          <Mail className="w-4 h-4 text-[#3f6212] shrink-0 mt-0.5" />
                          <div className="min-w-0 text-xs">
                            <p className="font-bold text-slate-900">{inv.companies?.name}</p>
                            <p className="text-[10px] text-slate-500">Role: {inv.role}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleRespondInvite(inv.token, 'ACCEPT', inv.id)}
                            disabled={respondingTo === inv.id}
                            className="flex-1 py-1 rounded-lg text-[10px] font-bold bg-[#a3e635] text-slate-900"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleRespondInvite(inv.token, 'DECLINE', inv.id)}
                            disabled={respondingTo === inv.id}
                            className="flex-1 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 text-center">
                    <p className="text-xs font-medium text-slate-400">No new notifications</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User Avatar */}
          <div
            onClick={() => navigate('/profile')}
            className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center font-bold text-xs text-white cursor-pointer hover:ring-2 hover:ring-[#a3e635] transition-all overflow-hidden shrink-0"
            title="Profile"
          >
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              user?.name?.charAt(0)?.toUpperCase() || 'U'
            )}
          </div>
        </div>
      </header>

      {/* Global Command Palette */}
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
    </>
  );
}