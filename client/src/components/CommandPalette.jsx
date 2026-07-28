import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import Modal from './Modal';
import {
  Search, LayoutDashboard, FolderKanban, CheckSquare, Building,
  Clock, CalendarDays, MessageSquare, UserPlus, X, User, Mail, ShieldCheck, Briefcase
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
  const [members, setMembers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const navigate = useNavigate();

  // Fetch company members when opened
  const fetchMembers = useCallback(async () => {
    if (!activeCompany) return;
    setLoadingMembers(true);
    try {
      const res = await API.get(`/companies/${activeCompany.id}`);
      if (res.data.success) {
        setMembers(res.data.company?.company_members || []);
      }
    } catch (err) {
      console.error('Error fetching members in search:', err);
    } finally {
      setLoadingMembers(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
      setQuery('');
      setSelectedUser(null);
    }
  }, [isOpen, fetchMembers]);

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

  // Filtered Members
  const filteredMembers = members.filter((m) => {
    const p = m.profiles || {};
    const nameMatch = p.name?.toLowerCase().includes(q);
    const usernameMatch = p.username?.toLowerCase().includes(q);
    const emailMatch = p.email?.toLowerCase().includes(q);
    const roleMatch = m.role?.toLowerCase().includes(q);
    return nameMatch || usernameMatch || emailMatch || roleMatch;
  });

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-3 sm:px-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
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
              placeholder="Search tasks, pages, or team members..."
              className="w-full text-sm sm:text-base outline-none text-slate-900 placeholder:text-slate-400 bg-transparent font-medium"
            />
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4 scrollbar-thin">
            {/* Team Members Section */}
            {filteredMembers.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 flex items-center gap-1">
                  <User className="w-3 h-3 text-[#3f6212]" /> Team Members ({filteredMembers.length})
                </p>
                <div className="space-y-1">
                  {filteredMembers.map((m) => {
                    const prof = m.profiles || {};
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedUser(m)}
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
                              {prof.name || 'Team Member'}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              @{prof.username || 'user'} • {m.role}
                            </p>
                          </div>
                        </div>

                        <span className="text-[10px] font-bold text-[#3f6212] bg-[#a3e635]/20 px-2.5 py-1 rounded-full group-hover:bg-[#a3e635] group-hover:text-slate-950 transition">
                          View Details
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

            {filteredCommands.length === 0 && filteredMembers.length === 0 && (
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
            <span className="font-semibold text-slate-500">WorkSphere Command</span>
          </div>
        </div>
      </div>

      {/* User Profile Detail Modal */}
      {selectedUser && (
        <Modal
          isOpen={!!selectedUser}
          onClose={() => setSelectedUser(null)}
          title="Team Member Profile"
        >
          {(() => {
            const prof = selectedUser.profiles || {};
            const badgeClass = ROLE_BADGES[selectedUser.role] || ROLE_BADGES.EMPLOYEE;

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
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeClass}`}>
                        {selectedUser.role}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Email */}
                  <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                      <Mail className="w-3.5 h-3.5 text-blue-500" />
                      <span>Email Address</span>
                    </div>
                    <p className="font-semibold text-slate-900 truncate">{prof.email || 'No email registered'}</p>
                  </div>

                  {/* Role */}
                  <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Workspace Role</span>
                    </div>
                    <p className="font-semibold text-slate-900">{selectedUser.role || 'EMPLOYEE'}</p>
                  </div>

                  {/* Department */}
                  <div className="p-3 rounded-2xl bg-white border border-slate-200/80 space-y-1 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                      <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                      <span>Department</span>
                    </div>
                    <p className="font-semibold text-slate-900">
                      {prof.departments?.name || prof.department || 'General Workspace'}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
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
        </Modal>
      )}
    </>
  );
}
