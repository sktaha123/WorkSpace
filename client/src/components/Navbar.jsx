import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Bell, Search, Plus, Menu, Check, X, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CommandPalette from './CommandPalette';
import API from '../services/api';
import toast from 'react-hot-toast';

export default function Navbar({ onMobileMenuToggle }) {
  const { user, companies, activeCompany } = useAuth();
  const navigate = useNavigate();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [myInvites, setMyInvites] = useState([]);
  const [respondingTo, setRespondingTo] = useState(null);
  const notifRef = useRef(null);

  const fetchNotificationsAndInvites = useCallback(async () => {
    try {
      const invRes = await API.get('/companies/my-invites');
      if (invRes.data.success) setMyInvites(invRes.data.invitations || []);
    } catch {
      // Silently fail — notifications are non-critical
    }
  }, []);

  useEffect(() => {
    fetchNotificationsAndInvites();
    const interval = setInterval(fetchNotificationsAndInvites, 30000); // Poll every 30s
    return () => clearInterval(interval);
  }, [fetchNotificationsAndInvites]);

  // Close notification popover when clicking outside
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
          window.location.reload(); // Refresh to load new company
        }
      }
    } catch (err) {
      console.error('Invite response error:', err);
      toast.error(err.response?.data?.message || 'Failed to respond to invite.');
    } finally {
      setRespondingTo(null);
    }
  };

  const totalUnread = myInvites.length + notifications.filter(n => !n.is_read).length;

  return (
    <>
      <header className="h-[74px] px-4 md:px-8 flex items-center justify-between sticky top-0 z-30 shrink-0 bg-white/80 backdrop-blur-md border-b border-slate-200/60 shadow-xs">
        {/* Left: Mobile Menu Toggle & Brand */}
        <div className="flex items-center space-x-3">
          <button
            onClick={onMobileMenuToggle}
            className="lg:hidden p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            aria-label="Toggle Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-3 cursor-pointer group" onClick={() => navigate('/dashboard')}>
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center font-black text-base text-[#09090b] bg-[#a3e635] shadow-[0_4px_16px_rgba(163,230,53,0.3)] group-hover:scale-105 transition-transform">
              W
            </div>
            <span className="text-lg font-extrabold text-slate-900 tracking-tight">WorkSphere</span>
          </div>
        </div>

        {/* Center: Search Bar */}
        <div className="flex-1 max-w-md mx-4 hidden md:block">
          <div
            onClick={() => setIsCommandOpen(true)}
            className="relative cursor-pointer group flex items-center bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200 rounded-full px-4 py-2.5 transition-all"
          >
            <Search className="w-4 h-4 text-slate-400 group-hover:text-slate-700 transition-colors mr-2.5 shrink-0" />
            <span className="text-sm text-slate-400 font-medium truncate">Search projects, tasks, departments...</span>
            <div className="ml-auto flex items-center space-x-1 shrink-0">
              <kbd className="text-[10px] bg-white border border-slate-200 text-slate-500 font-bold px-1.5 py-0.5 rounded-md shadow-2xs">⌘K</kbd>
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2.5 sm:space-x-4">
          {/* Mobile Search */}
          <button
            onClick={() => setIsCommandOpen(true)}
            className="md:hidden p-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* New Task Button — only for managers and above */}
          {(() => {
            const membership = companies?.find(c => c.companies?.id === activeCompany?.id);
            const role = membership?.role || 'EMPLOYEE';
            const canCreate = ['OWNER', 'ADMIN', 'MANAGER'].includes(role);
            return canCreate ? (
              <button
                onClick={() => navigate('/tasks')}
                className="ws-btn-primary text-xs sm:text-sm py-2 px-3.5 sm:px-5"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">New Task</span>
                <span className="sm:hidden">Task</span>
              </button>
            ) : null;
          })()}

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotificationOpen((v) => !v)}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 transition relative"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {totalUnread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#a3e635] text-slate-900 text-[9px] font-black flex items-center justify-center ring-2 ring-white">
                  {totalUnread > 9 ? '9+' : totalUnread}
                </span>
              )}
            </button>

            {/* Notification Popover */}
            {isNotificationOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-3xl p-4 shadow-2xl border border-slate-200/80 z-50 animate-fade-in">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                  <span className="text-sm font-extrabold text-slate-900">Inbox</span>
                  {totalUnread > 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#3f6212] bg-[#a3e635]/20 px-2 py-0.5 rounded-full">
                      {totalUnread} New
                    </span>
                  )}
                </div>

                {/* Workspace Invites */}
                {myInvites.length > 0 && (
                  <div className="space-y-2 mb-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1">
                      Workspace Invites
                    </p>
                    {myInvites.map((inv) => (
                      <div key={inv.id} className="p-3 rounded-2xl bg-[#a3e635]/10 border border-[#a3e635]/30 space-y-2">
                        <div className="flex items-start gap-2">
                          <Mail className="w-4 h-4 text-[#3f6212] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 leading-tight">
                              {inv.companies?.name || 'Unknown Workspace'}
                            </p>
                            {inv.message && (
                              <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2 italic">"{inv.message}"</p>
                            )}
                            <p className="text-[10px] text-slate-400 mt-0.5">Role: <strong>{inv.role}</strong></p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleRespondInvite(inv.token, 'ACCEPT', inv.id)}
                            disabled={respondingTo === inv.id}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold bg-[#a3e635] text-slate-900 hover:bg-[#8ef027] transition disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            onClick={() => handleRespondInvite(inv.token, 'DECLINE', inv.id)}
                            disabled={respondingTo === inv.id}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {totalUnread === 0 && (
                  <div className="py-6 text-center">
                    <Bell className="w-8 h-8 text-slate-200 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-400">No new notifications</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User Avatar */}
          <div
            onClick={() => navigate('/profile')}
            className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center font-bold text-sm text-white cursor-pointer hover:ring-4 hover:ring-[#a3e635]/30 transition-all overflow-hidden shrink-0 shadow-sm"
            title="View Profile"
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