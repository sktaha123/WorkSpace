import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Mail, UserCheck, Crown, Trash2,
  Clock, Send, Users, ChevronDown, User
} from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';
import SearchInput from '../components/SearchInput';

const ROLE_COLORS = {
  OWNER: 'ws-badge ws-badge-neon',
  ADMIN: 'ws-badge ws-badge-dark',
  MANAGER: 'ws-badge ws-badge-amber',
  EMPLOYEE: 'ws-badge ws-badge-gray',
};

export default function MembersPage() {
  const { activeCompany, user } = useAuth();
  const { canManageMembers } = usePermissions();

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteRole, setInviteRole] = useState('EMPLOYEE');
  const [inviteMessage, setInviteMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const debounceTimerRef = useRef(null);

  const fetchData = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}`);
      if (res.data.success) {
        setMembers(res.data.company?.company_members || []);
      }
    } catch (err) {
      console.error('Error loading members:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  const fetchPendingInvites = useCallback(async () => {
    if (!activeCompany || !canManageMembers) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/invitations`);
      if (res.data.success) {
        setPendingInvites(res.data.invitations || []);
      }
    } catch (err) {
      console.error('Error loading invitations:', err);
    }
  }, [activeCompany, canManageMembers]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchPendingInvites();
  }, [fetchPendingInvites]);

  // Debounced realtime search for users to invite
  const handleSearchChange = (query) => {
    setSearchQuery(query);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    if (!query || query.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await API.get(`/companies/${activeCompany.id}/search-users?query=${query}`);
        if (res.data.success) {
          setSearchResults(res.data.users || []);
        }
      } catch (err) {
        console.error('User search error:', err);
      } finally {
        setSearching(false);
      }
    }, 300);
  };

  const handleSendInvite = async (identifier) => {
    const target = identifier || inviteInput;
    if (!target) {
      toast.error('Please enter a username or email.');
      return;
    }
    setInviting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/invite`, {
        recipientIdentifier: target,
        role: inviteRole,
        message: inviteMessage.trim() || undefined,
      });
      if (res.data.success) {
        toast.success(res.data.message);
        setInviteInput('');
        setInviteMessage('');
        setSearchResults([]);
        setSearchQuery('');
        fetchPendingInvites();
      }
    } catch (err) {
      console.error('Invite error:', err);
      toast.error(err.response?.data?.message || 'Failed to send invite.');
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveMember = async (memberId, memberName) => {
    if (!window.confirm(`Are you sure you want to remove ${memberName} from the workspace?`)) return;
    setRemovingId(memberId);
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/members/${memberId}`);
      if (res.data.success) {
        toast.success(res.data.message);
        setMembers(prev => prev.filter(m => m.id !== memberId));
      }
    } catch (err) {
      console.error('Remove member error:', err);
      toast.error(err.response?.data?.message || 'Failed to remove member.');
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <TableSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Users className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Team Members</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage workspace members for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="ws-badge ws-badge-neon">{members.length} Members</span>
          {pendingInvites.length > 0 && (
            <span className="ws-badge ws-badge-amber">{pendingInvites.length} Pending</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT: Invite Panel */}
        {canManageMembers && (
          <div className="lg:col-span-1 space-y-4">
            <div className="ws-card p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-[#3f6212]" />
                <span>Send Workspace Invite</span>
              </h3>
              <p className="text-xs text-slate-500">
                Search for a registered user or enter their email/username to send an invite.
              </p>

              <div className="space-y-3 text-xs">
                {/* Search to find user */}
                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">
                    Realtime User Search
                  </label>
                  <SearchInput
                    value={searchQuery}
                    onChange={handleSearchChange}
                    placeholder="Search name or @username..."
                    loading={searching}
                  />

                  {searchResults.length > 0 && (
                    <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                      {searchResults.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden">
                              {u.avatar_url ? (
                                <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                u.name?.charAt(0)?.toUpperCase() || 'U'
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 leading-none text-xs">{u.name}</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">@{u.username}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setInviteInput(u.username);
                              setSearchResults([]);
                              setSearchQuery('');
                            }}
                            className="text-[10px] font-bold text-[#3f6212] bg-[#a3e635]/20 hover:bg-[#a3e635]/40 px-2.5 py-1 rounded-full transition"
                          >
                            Select
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Direct identifier input */}
                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">
                    Selected Recipient
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={inviteInput}
                      onChange={(e) => setInviteInput(e.target.value)}
                      className="ws-input w-full pl-9"
                      placeholder="username or email@example.com"
                    />
                  </div>
                </div>

                {/* Role */}
                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">
                    Assign Role
                  </label>
                  <div className="relative">
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="ws-input w-full appearance-none pr-8"
                    >
                      <option value="EMPLOYEE">Employee</option>
                      <option value="MANAGER">Manager</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
                </div>

                {/* Personal Message */}
                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">
                    Personal Message <span className="text-slate-400 font-normal normal-case">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={inviteMessage}
                    onChange={(e) => setInviteMessage(e.target.value)}
                    className="ws-input w-full resize-none"
                    placeholder="We'd love for you to join our team..."
                  />
                </div>

                <button
                  onClick={() => handleSendInvite()}
                  disabled={inviting || !inviteInput.trim()}
                  className="ws-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {inviting ? 'Sending Invite...' : 'Send Invite'}
                </button>
              </div>
            </div>

            {/* Pending Invitations */}
            {pendingInvites.length > 0 && (
              <div className="ws-card p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>Pending Invites ({pendingInvites.length})</span>
                </h3>
                <div className="space-y-2">
                  {pendingInvites.map((inv) => (
                    <div key={inv.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-xs">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-slate-900">@{inv.recipient_username || inv.recipient_email}</p>
                        <span className="ws-badge ws-badge-gray text-[9px]">{inv.role}</span>
                      </div>
                      <p className="text-slate-500 mt-1">Awaiting response...</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* RIGHT: Members List */}
        <div className={canManageMembers ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <div className="ws-card p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>Active Team Members ({members.length})</span>
            </h3>

            <div className="space-y-2">
              {members.map((m) => {
                const profile = m.profiles || {};
                const isOwner = m.role === 'OWNER';
                const isCurrentUser = m.user_id === user?.id;
                const canRemoveThis = canManageMembers && !isOwner && !isCurrentUser;

                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3 group transition hover:bg-white hover:border-slate-300 hover:shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
                        {profile.avatar_url ? (
                          <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          profile.name?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-extrabold text-slate-900 text-xs truncate">
                            {profile.name || 'Team Member'}
                          </p>
                          {isOwner && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" title="Workspace Owner" />}
                          {isCurrentUser && (
                            <span className="text-[9px] text-[#3f6212] bg-[#a3e635]/20 px-1.5 py-0.5 rounded-full font-bold">You</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium">@{profile.username || 'user'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`${ROLE_COLORS[m.role] || 'ws-badge ws-badge-gray'} text-[10px]`}>
                        {m.role}
                      </span>

                      {canRemoveThis && (
                        <button
                          onClick={() => handleRemoveMember(m.id, profile.name || 'this member')}
                          disabled={removingId === m.id}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all disabled:opacity-50"
                          title="Remove member"
                        >
                          {removingId === m.id ? (
                            <div className="w-4 h-4 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {members.length === 0 && (
                <div className="py-12 text-center">
                  <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="font-bold text-slate-500 text-sm">No members yet</p>
                  <p className="text-xs text-slate-400 mt-1">Send an invite to grow your team</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
