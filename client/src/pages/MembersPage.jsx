import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Trash2, Send, Users, Search, Filter, Circle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';

const ROLE_COLORS = {
  OWNER: 'ws-badge ws-badge-neon',
  ADMIN: 'ws-badge ws-badge-dark',
  MANAGER: 'ws-badge ws-badge-amber',
  EMPLOYEE: 'ws-badge ws-badge-gray',
};

const getInitials = (value, fallback = 'U') => {
  const text = String(value || '').trim();
  if (!text) return fallback;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 2).map(word => word[0]).join('').toUpperCase();
};

const getDisplayName = (person, fallback = 'User') => {
  if (!person) return fallback;
  return person.name?.trim() || person.username?.trim() || person.email?.split('@')[0] || fallback;
};

const getHandle = (person, fallback = 'user') => {
  if (!person) return fallback;
  return person.username?.trim() || person.email?.split('@')[0] || fallback;
};

export default function MembersPage() {
  const { activeCompany, user } = useAuth();
  const { canManageMembers, canInviteMembers } = usePermissions();

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [loading, setLoading] = useState(true);

  // Live member search & role filter state
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // Invite composer search state
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteRole, setInviteRole] = useState('EMPLOYEE');
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviting, setInviting] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const debounceTimerRef = useRef(null);

  const fetchData = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [compRes, attRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}`),
        API.get(`/companies/${activeCompany.id}/attendance?date=${new Date().toISOString().split('T')[0]}`),
      ]);

      if (compRes.data.success) {
        setMembers(compRes.data.company?.company_members || []);
      }
      if (attRes.data.success) {
        setTodayAttendance(attRes.data.attendances || []);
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
  const handleInviteInputChange = (query) => {
    setInviteInput(query);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    const trimmed = query?.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await API.get(`/companies/${activeCompany.id}/search-users?query=${encodeURIComponent(trimmed)}`);
        if (res.data.success) {
          setSearchResults(res.data.users || []);
        }
      } catch (err) {
        console.error('Error searching users:', err);
      } finally {
        setSearching(false);
      }
    }, 300);
  };

  const handleSendInvite = async (recipientIdentifier) => {
    if (!recipientIdentifier?.trim()) return;
    setInviting(true);

    try {
      const res = await API.post(`/companies/${activeCompany.id}/invite`, {
        recipientIdentifier,
        role: inviteRole,
        message: inviteMessage,
      });

      if (res.data.success) {
        toast.success(res.data.message);
        setInviteInput('');
        setInviteMessage('');
        setSearchResults([]);
        fetchPendingInvites();
      }
    } catch (err) {
      console.error('Invite send error:', err);
      toast.error(err.response?.data?.message || 'Failed to send invite.');
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId, newRole) => {
    try {
      const res = await API.put(`/companies/${activeCompany.id}/members/${memberId}`, { role: newRole });
      if (res.data.success) {
        toast.success(`Role updated to ${newRole}!`);
        setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role: newRole } : m));
      }
    } catch (err) {
      toast.error('Failed to update member role.');
    }
  };

  const handleRemoveMember = async (memberId) => {
    setRemovingId(memberId);
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/members/${memberId}`);
      if (res.data.success) {
        toast.success(res.data.message);
        setMembers(prev => prev.filter(m => m.id !== memberId));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove member.');
    } finally {
      setRemovingId(null);
    }
  };

  // Map today's attendance state per user
  const attendanceMap = {};
  todayAttendance.forEach(a => {
    attendanceMap[a.user_id] = a;
  });

  // Client-side filtering for live member search & role filter
  const filteredMembers = members.filter(m => {
    const profile = m.profiles || {};
    const q = memberSearchQuery.trim().toLowerCase();

    const matchesSearch = !q || (
      profile.name?.toLowerCase().includes(q) ||
      profile.username?.toLowerCase().includes(q) ||
      profile.email?.toLowerCase().includes(q)
    );

    const matchesRole = roleFilter === 'ALL' || m.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 sm:gap-2.5">
            <Users className="w-6 h-6 sm:w-7 sm:h-7 text-[#3f6212] shrink-0" />
            <span className="truncate">Team Members & Roles</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage roles, workspace permissions & live attendance status for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        <span className="ws-badge ws-badge-gray flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold shrink-0">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>{members.length} member{members.length === 1 ? '' : 's'}</span>
        </span>
      </div>

      {/* Single unified surface: toolbar (search, filter, invite) flows into the table */}
      <div className="ws-card overflow-hidden">
        {/* Search + role filter */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearchQuery}
              onChange={e => setMemberSearchQuery(e.target.value)}
              placeholder="Search members by name, username..."
              className="ws-input pl-10 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="ws-input py-2 text-xs font-bold shrink-0 max-w-[160px]"
            >
              <option value="ALL">All Roles</option>
              <option value="OWNER">Owner</option>
              <option value="ADMIN">Admin</option>
              <option value="MANAGER">Manager</option>
              <option value="EMPLOYEE">Employee</option>
            </select>
          </div>
        </div>

        {/* Invite composer */}
        {canInviteMembers && (
          <div className="p-4 sm:p-5 border-b border-slate-100">
            <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-2 mb-3">
              <Send className="w-3.5 h-3.5 text-[#3f6212]" />
              <span>Invite to Workspace</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 relative">
                <input
                  type="text"
                  value={inviteInput}
                  onChange={e => handleInviteInputChange(e.target.value)}
                  placeholder="Search registered user by name, username or email..."
                  className="ws-input text-xs"
                />

                {searchResults.length > 0 && (
                  <div className="absolute left-0 top-full mt-1 w-full bg-white rounded-2xl p-2 shadow-2xl border border-slate-200 z-50 space-y-1 max-h-60 overflow-y-auto scrollbar-thin">
                    {searchResults.map(u => (
                      <div
                        key={u.id}
                        onClick={() => handleSendInvite(u.username || u.name)}
                        className="p-2.5 rounded-xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                            {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <span>{getInitials(getDisplayName(u, 'U'), 'U')}</span>}
                          </div>
                          <div className="text-xs">
                            <p className="font-extrabold text-slate-900">{getDisplayName(u, 'User')}</p>
                            <p className="text-[10px] text-slate-500 font-mono">@{getHandle(u, 'user')}</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-extrabold text-[#3f6212] bg-[#a3e635]/20 px-2 py-0.5 rounded-full">
                          Invite
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <select
                value={inviteRole}
                onChange={e => setInviteRole(e.target.value)}
                className="ws-input text-xs font-bold"
              >
                <option value="ADMIN">Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="EMPLOYEE">Employee</option>
              </select>
            </div>
          </div>
        )}

        {/* Members table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="p-4">Member</th>
                <th className="p-4">Role</th>
                <th className="p-4">Clock-In Status (Today)</th>
                <th className="p-4">Joined Date</th>
                {canManageMembers && <th className="p-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400 font-medium text-xs">
                    No members match your search criteria.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => {
                  const p = m.profiles || {};
                  const isOwner = m.role === 'OWNER';
                  const isSelf = m.user_id === user?.id;

                  const att = attendanceMap[m.user_id];
                  const isClockedInToday = att?.clock_in && !att?.clock_out;
                  const clockInTimeStr = att?.clock_in ? new Date(att.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4 font-bold text-slate-900 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {p.avatar_url ? (
                            <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span>{getInitials(getDisplayName(p, 'Member'), 'M')}</span>
                          )}
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-900">{getDisplayName(p, 'Member')}</p>
                          <p className="text-[10px] text-slate-500 font-mono font-normal">@{getHandle(p, 'user')}</p>
                        </div>
                      </td>

                      <td className="p-4">
                        {canManageMembers && !isOwner && !isSelf ? (
                          <select
                            value={m.role}
                            onChange={e => handleRoleChange(m.id, e.target.value)}
                            className="text-xs font-extrabold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 cursor-pointer"
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="MANAGER">MANAGER</option>
                            <option value="EMPLOYEE">EMPLOYEE</option>
                          </select>
                        ) : (
                          <span className={ROLE_COLORS[m.role] || 'ws-badge'}>
                            {m.role}
                          </span>
                        )}
                      </td>

                      <td className="p-4">
                        {isClockedInToday ? (
                          <span className="ws-badge ws-badge-neon text-[10px] flex items-center gap-1.5 w-fit">
                            <span className="w-2 h-2 rounded-full bg-[#3f6212] animate-pulse" />
                            <span>Clocked In ({clockInTimeStr})</span>
                          </span>
                        ) : att?.clock_out ? (
                          <span className="ws-badge ws-badge-gray text-[10px] flex items-center gap-1.5 w-fit">
                            <Circle className="w-2 h-2 text-slate-400 fill-slate-400" />
                            <span>Clocked Out ({att.duration_minutes || 0}m)</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Not Clocked In Today</span>
                        )}
                      </td>

                      <td className="p-4 text-xs text-slate-500 font-mono">
                        {new Date(m.joined_at || Date.now()).toLocaleDateString()}
                      </td>

                      {canManageMembers && (
                        <td className="p-4 text-right">
                          {!isOwner && !isSelf && (
                            <button
                              onClick={() => handleRemoveMember(m.id)}
                              disabled={removingId === m.id}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 transition"
                              title="Remove member"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}