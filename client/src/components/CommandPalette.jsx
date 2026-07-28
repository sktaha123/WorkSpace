import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Search, LayoutDashboard, FolderKanban, CheckSquare, Building,
  Clock, CalendarDays, MessageSquare, UserPlus, X, User, Mail, ShieldCheck, Briefcase, Globe
} from 'lucide-react';

const commands = [
  { label: 'Overview Dashboard', path: '/dashboard', icon: LayoutDashboard, category: 'Navigation' },
  { label: 'Projects & Workflows', path: '/projects', icon: FolderKanban, category: 'Navigation' },
  { label: 'Tasks Board', path: '/tasks', icon: CheckSquare, category: 'Navigation' },
  { label: 'Departments & Roles', path: '/departments', icon: Building, category: 'Navigation' },
  { label: 'Attendance Tracker', path: '/attendance', icon: Clock, category: 'HR' },
  { label: 'Leave Requests', path: '/leaves', icon: CalendarDays, category: 'HR' },
  { label: 'Realtime Chat', path: '/chat', icon: MessageSquare, category: 'Communication' },
  { label: 'Team Members', path: '/members', icon: UserPlus, category: 'Team' },
];

const ROLE_BADGES = {
  OWNER: 'bg-amber-100 text-amber-800 border-amber-300',
  ADMIN: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  MANAGER: 'bg-blue-100 text-blue-800 border-blue-300',
  EMPLOYEE: 'bg-slate-100 text-slate-700 border-slate-300',
};

export default function CommandPalette({ isOpen, onClose }) {
  const { activeCompany } = useAuth();
  const [query, setQuery] = useState('');
  // All users from global search
  const [allUsers, setAllUsers] = useState([]);
  // Company members for role info
  const [members, setMembers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const navigate = useNavigate();

  // Build a memberId->role map for displaying role badges
  const memberRoleMap = React.useMemo(() => {
    const map = {};
    members.forEach(m => { map[m.user_id] = m.role; });
    return map;
  }, [members]);

  // Fetch company members for role info
  const fetchMembers = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}`);
      if (res.data.success) {
        setMembers(res.data.company?.company_members || []);
      }
    } catch { /* silent */ }
  }, [activeCompany]);

  // Search ALL users globally (uses the profiles table — not filtered by company)
  const searchAllUsers = useCallback(async (q) => {
    if (!activeCompany || !q.trim()) { setAllUsers([]); return; }
    setLoadingUsers(true);
    try {
      // Re-use the existing search-users endpoint but include current members too
      // by passing a special flag. Since the endpoint filters out members, we also
      // merge the company members array to show everyone.
      const res = await API.get(
        `/companies/${activeCompany.id}/search-users?query=${encodeURIComponent(q.trim())}`
      );
      if (res.data.success) {
        // Merge non-member results with matching company members (already fetched)
        const nonMemberUsers = res.data.users || [];
        // Also include company members that match the query
        const q_lower = q.trim().toLowerCase();
        const matchingMembers = members
          .filter(m => {
            const p = m.profiles || {};
            return (
              p.name?.toLowerCase().includes(q_lower) ||
              p.username?.toLowerCase().includes(q_lower) ||
              p.email?.toLowerCase().includes(q_lower) ||
              m.role?.toLowerCase().includes(q_lower)
            );
          })
          .map(m => ({ ...(m.profiles || {}), _isMember: true, _role: m.role }));

        // Deduplicate: prefer member entry if both exist
        const memberIds = new Set(matchingMembers.map(u => u.id));
        const dedupedNonMembers = nonMemberUsers.filter(u => !memberIds.has(u.id));

        setAllUsers([...matchingMembers, ...dedupedNonMembers]);
      }
    } catch { setAllUsers([]); }
    finally { setLoadingUsers(false); }
  }, [activeCompany, members]);

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
      setQuery('');
      setSelectedUser(null);
      setAllUsers([]);
    }
  }, [isOpen, fetchMembers]);

  // Debounced search when query changes
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (query.trim()) searchAllUsers(query);
      else setAllUsers([]);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, isOpen, searchAllUsers]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        if (selectedUser) setSelectedUser(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, selectedUser]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();

  // Filtered Commands
  const filteredCommands = commands.filter((cmd) =>
    cmd.label.toLowerCase().includes(q) ||
    cmd.category.toLowerCase().includes(q)
  );

  // Show users list when there's a query and results, or always show recent/all members when empty
  const showUsers = allUsers.length > 0;
  const showDefaultMembers = !q && members.length > 0;

  return (
    <>
      {/* Full-screen overlay — solid dark bg, high z-index above navbar */}
      <div
        className="fixed inset-0 z-[200] flex items-start justify-center pt-16 sm:pt-20 px-3 sm:px-4"
        style={{ backgroundColor: 'rgba(9, 9, 11, 0.85)' }}
        onClick={onClose}
      >
        <div
          className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search Header */}
          <div className="p-3.5 sm:p-4 flex items-center gap-3 border-b border-slate-100 shrink-0">
            <Search className="w-5 h-5 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages, or any user on WorkSphere..."
              className="w-full text-sm sm:text-base outline-none text-slate-900 placeholder:text-slate-400 bg-transparent font-medium"
            />
            {loadingUsers && (
              <div className="w-4 h-4 border-2 border-[#3f6212] border-t-transparent rounded-full animate-spin shrink-0" />
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">

            {/* Users Section — from global search */}
            {(showUsers || showDefaultMembers) && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 flex items-center gap-1">
                  {q ? (
                    <><Globe className="w-3 h-3 text-[#3f6212]" /> All Users ({allUsers.length})</>
                  ) : (
                    <><User className="w-3 h-3 text-[#3f6212]" /> Team Members ({members.length})</>
                  )}
                </p>
                <div className="space-y-1">
                  {(q ? allUsers : members.slice(0, 8)).map((m) => {
                    // handle both allUsers (flat profile) and members (nested)
                    const isFlat = !m.profiles;
                    const prof = isFlat ? m : (m.profiles || {});
                    const role = m._role || (isFlat ? memberRoleMap[m.id] : m.role);
                    const isMember = m._isMember || !isFlat;
                    return (
                      <div
                        key={prof.id || m.id}
                        onClick={() => setSelectedUser({ prof, role, isMember })}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-slate-50/70 hover:bg-white hover:shadow-sm border border-slate-200/60 hover:border-slate-300 transition cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-2xl bg-slate-900 text-white font-bold flex items-center justify-center overflow-hidden shrink-0 text-xs">
                            {prof.avatar_url ? (
                              <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              prof.name?.charAt(0)?.toUpperCase() || 'U'
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate leading-snug">
                              {prof.name || 'User'}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              @{prof.username || 'user'}
                              {role && <span> · {role}</span>}
                              {!isMember && <span className="ml-1 text-blue-400 font-semibold">· App User</span>}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-[#3f6212] bg-[#a3e635]/20 px-2.5 py-1 rounded-full group-hover:bg-[#a3e635] group-hover:text-slate-950 transition">
                          View Profile
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Navigation Commands Section */}
            {filteredCommands.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2">
                  Navigation & Tools
                </p>
                <div className="space-y-1">
                  {filteredCommands.map((cmd) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.path}
                        onClick={() => {
                          navigate(cmd.path);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-100/80 transition group text-left"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-xl bg-slate-100 group-hover:bg-[#a3e635] text-slate-700 group-hover:text-slate-950 transition">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900 leading-none">{cmd.label}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">{cmd.category}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-400 group-hover:text-slate-700">Go →</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {q && filteredCommands.length === 0 && allUsers.length === 0 && !loadingUsers && (
              <div className="py-12 text-center text-slate-400">
                <Search className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs font-bold text-slate-500">No results found for "{query}"</p>
                <p className="text-[11px] text-slate-400 mt-1">Try searching for a member name, role, or feature</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-between items-center text-[11px] text-slate-400 shrink-0">
            <span>Press <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-semibold text-slate-600">Esc</kbd> to exit</span>
            <span className="font-semibold text-slate-500">WorkSphere Search</span>
          </div>
        </div>
      </div>

      {/* User Profile Detail — solid overlay modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(9, 9, 11, 0.92)' }}
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="ws-card w-full max-w-md p-0 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
              <h3 className="text-base font-extrabold text-slate-900">
                {selectedUser.isMember ? 'Team Member Profile' : 'User Profile'}
              </h3>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {(() => {
                const { prof, role, isMember } = selectedUser;
                const badgeClass = ROLE_BADGES[role] || ROLE_BADGES.EMPLOYEE;
                return (
                  <div className="space-y-5 text-xs">
                    {/* Header Profile Hero */}
                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                      <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white font-bold text-xl flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                        {prof.avatar_url ? (
                          <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          prof.name?.charAt(0)?.toUpperCase() || 'U'
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold text-slate-900 text-base leading-snug truncate">
                          {prof.name || 'Workspace Member'}
                        </h3>
                        <p className="text-slate-400 text-xs font-semibold">@{prof.username || 'user'}</p>
                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          {isMember && role && (
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeClass}`}>
                              {role}
                            </span>
                          )}
                          {!isMember && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border bg-blue-50 text-blue-700 border-blue-200">
                              App User
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {prof.email && (
                        <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1">
                          <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                            <Mail className="w-3.5 h-3.5 text-blue-500" />
                            <span>Email Address</span>
                          </div>
                          <p className="font-semibold text-slate-900 truncate">{prof.email}</p>
                        </div>
                      )}

                      {isMember && role && (
                        <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1">
                          <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Workspace Role</span>
                          </div>
                          <p className="font-semibold text-slate-900">{role}</p>
                        </div>
                      )}

                      {(prof.departments?.name || prof.department) && (
                        <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1 sm:col-span-2">
                          <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                            <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                            <span>Department</span>
                          </div>
                          <p className="font-semibold text-slate-900">
                            {prof.departments?.name || prof.department}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Action */}
                    <div className="pt-2 flex items-center gap-2">
                      <button
                        onClick={() => {
                          setSelectedUser(null);
                          onClose();
                          navigate('/chat');
                        }}
                        className="ws-btn-primary w-full py-2.5 flex items-center justify-center gap-2 text-xs"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Send Message on Chat</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
