import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Trash2, Send, Users, Search, Filter, Circle, UserPlus, X, ChevronDown, ExternalLink
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { TableSkeleton } from '../components/SkeletonLoader';
import { assignableRoles, roleLabel, OWNER_WARNING } from '../utils/roles';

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
  const confirm = useConfirm();
  const { activeCompany, user, userRole, isSuperAdmin } = useAuth();
  const { canManageMembers, canInviteMembers } = usePermissions();
  const navigate = useNavigate();
  const roles = assignableRoles(userRole, isSuperAdmin);

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [loading, setLoading] = useState(true);

  // Member list filter
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // Invite panel
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [inviteSearchResults, setInviteSearchResults] = useState([]);
  const [inviteSearching, setInviteSearching] = useState(false);
  const [inviteQueue, setInviteQueue] = useState([]); // [{ user, role }]
  const [sendingInvites, setSendingInvites] = useState(false);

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

  // Debounced user search for invite panel
  const handleInviteSearch = (query) => {
    setInviteSearch(query);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    const trimmed = query?.trim();
    if (!trimmed) { setInviteSearchResults([]); setInviteSearching(false); return; }
    setInviteSearching(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await API.get(`/companies/${activeCompany.id}/search-users?query=${encodeURIComponent(trimmed)}`);
        if (res.data.success) setInviteSearchResults(res.data.users || []);
      } catch (err) {
        console.error('Invite search error:', err);
      } finally {
        setInviteSearching(false);
      }
    }, 300);
  };

  const addToQueue = (user) => {
    if (inviteQueue.some(q => q.user.id === user.id)) return;
    setInviteQueue(prev => [...prev, { user, role: 'EMPLOYEE' }]);
    setInviteSearch('');
    setInviteSearchResults([]);
  };

  const removeFromQueue = (userId) => setInviteQueue(prev => prev.filter(q => q.user.id !== userId));

  const updateQueueRole = (userId, role) => {
    setInviteQueue(prev => prev.map(q => q.user.id === userId ? { ...q, role } : q));
  };

  const handleSendAllInvites = async () => {
    if (inviteQueue.length === 0) return;
    if (inviteQueue.some(q => q.role === 'OWNER') && !(await confirm({ title: 'Invite an Owner?', message: OWNER_WARNING, confirmLabel: 'Continue', tone: 'danger' }))) return;
    setSendingInvites(true);
    let sent = 0;
    for (const { user: u, role } of inviteQueue) {
      try {
        const res = await API.post(`/companies/${activeCompany.id}/invite`, {
          recipientIdentifier: u.username || u.email,
          role,
          message: '',
        });
        if (res.data.success) sent++;
      } catch (err) {
        toast.error(`Failed to invite ${getDisplayName(u)}: ${err.response?.data?.message || 'Error'}`);
      }
    }
    if (sent > 0) toast.success(`${sent} invite${sent > 1 ? 's' : ''} sent!`);
    setInviteQueue([]);
    setShowInvitePanel(false);
    fetchPendingInvites();
    setSendingInvites(false);
  };

  const handleRoleChange = async (memberId, newRole) => {
    if (newRole === 'OWNER' && !(await confirm({ title: 'Make this member an Owner?', message: OWNER_WARNING, confirmLabel: 'Make Owner', tone: 'danger' }))) return;
    try {
      const res = await API.put(`/companies/${activeCompany.id}/members/${memberId}`, { role: newRole });
      if (res.data.success) {
        toast.success(`Role updated to ${newRole}!`);
        setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role: newRole } : m));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update member role.');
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

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 sm:gap-2.5">
            <Users className="w-6 h-6 sm:w-7 sm:h-7 text-brand-ink shrink-0" />
            <span className="truncate">Team Members</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage roles, workspace permissions &amp; live attendance status for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="ws-badge ws-badge-gray flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            {members.length} member{members.length === 1 ? '' : 's'}
          </span>
          {canInviteMembers && (
            <button
              onClick={() => { setShowInvitePanel(v => !v); setInviteQueue([]); setInviteSearch(''); setInviteSearchResults([]); }}
              className="ws-btn-primary flex items-center gap-2 py-2 px-4 text-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Member
            </button>
          )}
        </div>
      </div>

      {/* ── Vercel-style Invite Panel ── */}
      {showInvitePanel && (
        <div className="ws-card p-5 sm:p-6 space-y-5 animate-slide-down border-2 border-brand/40">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Add Members</h2>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">Search for users and add them to your invite list before sending.</p>
            </div>
            <button onClick={() => setShowInvitePanel(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search bar wrapper with constrained width */}
<div className="relative w-full max-w-md">
  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
  <input
    type="text"
    value={inviteSearch}
    onChange={e => handleInviteSearch(e.target.value)}
    placeholder="Search by name, username or email..."
    className="ws-input !pl-10 py-2 text-xs w-full"
  />

  {/* Dropdown results */}
  {(inviteSearchResults.length > 0 || inviteSearching) && (
    <div className="absolute left-0 top-full mt-1 w-full bg-white rounded-2xl p-2 shadow-2xl border border-slate-200 z-50 space-y-1 max-h-60 overflow-y-auto scrollbar-thin">
      {inviteSearching ? (
        <p className="px-3 py-2 text-xs text-slate-400 font-medium">Searching...</p>
      ) : (
        inviteSearchResults.map(u => {
          const inQueue = inviteQueue.some(q => q.user.id === u.id);
          return (
            <div key={u.id} className="p-2.5 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => { navigate(`/users/${u.username}`); }}
                className="flex items-center gap-2.5 min-w-0 text-left"
              >
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                  {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <span>{getInitials(getDisplayName(u), 'U')}</span>}
                </div>
                <div className="text-xs min-w-0">
                  <p className="font-extrabold text-slate-900 truncate">{getDisplayName(u)}</p>
                  <p className="text-[10px] text-slate-500 font-mono truncate">@{getHandle(u)}</p>
                </div>
              </button>

              {inQueue ? (
                <span className="text-[10px] font-bold text-slate-400 shrink-0">Added</span>
              ) : (
                <button
                  type="button"
                  onClick={() => addToQueue(u)}
                  className="text-[10px] font-extrabold text-brand-ink bg-brand/20 hover:bg-brand/40 px-3 py-1 rounded-full transition shrink-0"
                >
                  + Invite
                </button>
              )}
            </div>
          );
        })
      )}
    </div>
  )}
</div>

          {/* Invite Queue */}
          {inviteQueue.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Pending Invite List</p>
              <div className="space-y-2">
                {inviteQueue.map(({ user: u, role }) => (
                  <div key={u.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                      {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <span>{getInitials(getDisplayName(u), 'U')}</span>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{getDisplayName(u)}</p>
                      <p className="text-[10px] text-slate-500 font-mono truncate">@{getHandle(u)}</p>
                    </div>
                    {/* Role selector per user */}
                    <select
                      aria-label={`Role for ${getDisplayName(u)}`}
                      value={role}
                      onChange={e => updateQueueRole(u.id, e.target.value)}
                      className="text-[11px] font-bold bg-white border border-slate-200 rounded-lg px-2 py-1 cursor-pointer shrink-0"
                    >
                      {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                    </select>
                    <button onClick={() => removeFromQueue(u.id)} className="p-1 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Send all button */}
              <button
                onClick={handleSendAllInvites}
                disabled={sendingInvites}
                className="w-full ws-btn-primary py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingInvites ? 'Sending...' : `Send ${inviteQueue.length} Invite${inviteQueue.length > 1 ? 's' : ''}`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Members Table Card */}
      <div className="ws-card overflow-hidden">
        {/* Toolbar: search + role filter */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
            <input
              type="text"
              value={memberSearchQuery}
              onChange={e => setMemberSearchQuery(e.target.value)}
              placeholder="Search members by name, username..."
              aria-label="Search members"
              className="ws-input !pl-10 py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              aria-label="Filter by role"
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

        {/* Members table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="p-4">Member</th>
                <th className="p-4">Role</th>
                <th className="p-4">Attendance (Today)</th>
                <th className="p-4">Joined</th>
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
                      <td className="p-4 font-bold text-slate-900">
                        <div className="flex items-center gap-3">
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
                        </div>
                      </td>

                      <td className="p-4">
                        {canManageMembers && !isOwner && !isSelf && (roles.includes('ADMIN') || m.role !== 'ADMIN') ? (
                          <select
                            aria-label={`Role of ${getDisplayName(p, 'member')}`}
                            value={m.role}
                            onChange={e => handleRoleChange(m.id, e.target.value)}
                            className="text-xs font-extrabold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 cursor-pointer"
                          >
                            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        ) : (
                          <span className={ROLE_COLORS[m.role] || 'ws-badge'}>{m.role}</span>
                        )}
                      </td>

                      <td className="p-4">
                        {isClockedInToday ? (
                          <span className="ws-badge ws-badge-neon text-[10px] flex items-center gap-1.5 w-fit">
                            <span className="w-2 h-2 rounded-full bg-brand-ink animate-pulse" />
                            Present ({clockInTimeStr})
                          </span>
                        ) : att?.clock_out ? (
                          <span className="ws-badge ws-badge-gray text-[10px] flex items-center gap-1.5 w-fit">
                            <Circle className="w-2 h-2 text-slate-400 fill-slate-400" />
                            Done ({att.duration_minutes || 0}m)
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Not Present</span>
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