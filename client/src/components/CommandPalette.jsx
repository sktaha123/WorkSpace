import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Search, LayoutDashboard, FolderKanban, CheckSquare, Building,
  Clock, CalendarDays, MessageSquare, UserPlus, X, User, ShieldCheck, Building2, BadgeCheck, Target
} from 'lucide-react';

const commands = [
  { label: 'Overview Dashboard', path: '/dashboard', icon: LayoutDashboard, category: 'Navigation' },
  { label: 'OKRs', path: '/okrs', icon: Target, category: 'Navigation' },
  { label: 'Projects & Workflows', path: '/projects', icon: FolderKanban, category: 'Navigation' },
  { label: 'Tasks Board', path: '/tasks', icon: CheckSquare, category: 'Navigation' },
  { label: 'Departments & Roles', path: '/departments', icon: Building, category: 'Navigation' },
  { label: 'Attendance Tracker', path: '/attendance', icon: Clock, category: 'HR' },
  { label: 'Leave Requests', path: '/leaves', icon: CalendarDays, category: 'HR' },
  { label: 'Realtime Chat', path: '/chat', icon: MessageSquare, category: 'Communication' },
  { label: 'Team Members', path: '/members', icon: UserPlus, category: 'Team' },
  { label: 'Company Profile', path: '/company-profile', icon: Building, category: 'Organization' },
  { label: 'Company Verification', path: '/company-verification', icon: ShieldCheck, category: 'Organization' },
];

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
  return person?.username?.trim() || person?.email?.split('@')[0] || fallback;
};

export default function CommandPalette({ isOpen, onClose }) {
  const { activeCompany } = useAuth();
  const [query, setQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [companyResults, setCompanyResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const navigate = useNavigate();
  const debounceRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setUserResults([]);
      setCompanyResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Debounced global user + company search
  const handleQueryChange = (q) => {
    setQuery(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const clean = q.trim();
    if (!clean) {
      setUserResults([]);
      setCompanyResults([]);
      setSearchingUsers(false);
      return;
    }

    setSearchingUsers(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const [userRes, companyRes] = await Promise.all([
          API.get(`/users/search?q=${encodeURIComponent(clean)}`),
          API.get(`/companies/search?q=${encodeURIComponent(clean)}`),
        ]);
        setUserResults(userRes.data.success ? (userRes.data.users || []) : []);
        setCompanyResults(companyRes.data.success ? (companyRes.data.companies || []) : []);
      } catch (err) {
        console.error('CommandPalette search error:', err);
      } finally {
        setSearchingUsers(false);
      }
    }, 200);
  };

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const filteredCommands = commands.filter(c => c.label.toLowerCase().includes(q));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-16 px-4 animate-fade-in">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-3xl shadow-2xl border border-slate-200/80 w-full max-w-xl overflow-hidden z-10 space-y-2">
        {/* Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-slate-100 gap-3">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={e => handleQueryChange(e.target.value)}
            placeholder="Search app commands or find platform users by @username..."
            className="w-full bg-transparent border-none outline-none text-slate-900 text-sm font-medium placeholder:text-slate-400"
          />
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="max-h-96 overflow-y-auto p-2 space-y-4 scrollbar-thin">
          {/* People & Platform Users Section */}
          {query.trim() && (
            <div className="space-y-1">
              <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                People
              </p>
              {searchingUsers ? (
                <p className="px-3 py-2 text-xs font-medium text-slate-400">Searching...</p>
              ) : userResults.length === 0 ? (
                <p className="px-3 py-2 text-xs font-medium text-slate-400">No users found</p>
              ) : (
                userResults.map(user => (
                  <div
                    key={user.id}
                    onClick={() => { onClose(); navigate(`/users/${user.username}`); }}
                    className="p-2.5 rounded-2xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                        {user.avatar_url ? (
                          <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span>{getInitials(getDisplayName(user, 'User'), 'U')}</span>
                        )}
                      </div>
                      <div className="min-w-0 text-xs">
                        <p className="font-extrabold text-slate-900 truncate">{getDisplayName(user, 'User')}</p>
                        <p className="text-[10px] font-mono text-slate-500 truncate">@{getHandle(user, 'user')}</p>
                      </div>
                    </div>
                    <span className={`ws-badge text-[9px] ${user.is_public ? 'ws-badge-neon' : 'ws-badge-gray'}`}>
                      {user.is_public ? 'Public' : 'Private'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Companies Section */}
          {query.trim() && !searchingUsers && companyResults.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-100">
              <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Companies
              </p>
              {companyResults.map(c => (
                <div
                  key={c.id}
                  onClick={() => { onClose(); navigate(`/companies/${c.id}`); }}
                  className="p-2.5 rounded-2xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden">
                        {c.logo ? (
                          <img src={c.logo} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Building2 className="w-4 h-4 text-white/80" />
                        )}
                      </div>
                      {c.is_verified && (
                        <span className="absolute -bottom-1 -right-1 bg-white rounded-full p-px shadow-sm">
                          <BadgeCheck className="w-3 h-3 text-emerald-500" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 text-xs">
                      <p className="font-extrabold text-slate-900 truncate">{c.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{c.industry || 'Company'}{c.city ? ` · ${c.city}` : ''}</p>
                    </div>
                  </div>
                  {c.is_verified ? (
                    <span className="ws-badge text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                      <BadgeCheck className="w-2.5 h-2.5" /> Verified
                    </span>
                  ) : (
                    <span className="ws-badge ws-badge-gray text-[9px]">Unverified</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Navigation Commands Section */}
          <div className="space-y-1">
            <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              App Navigation
            </p>
            {filteredCommands.length === 0 ? (
              <p className="px-3 py-2 text-xs font-medium text-slate-400">No matching commands</p>
            ) : (
              filteredCommands.map(cmd => {
                const Icon = cmd.icon;
                return (
                  <div
                    key={cmd.path}
                    onClick={() => {
                      onClose();
                      navigate(cmd.path);
                    }}
                    className="p-2.5 rounded-2xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-xl bg-slate-100 text-slate-700">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-extrabold text-slate-900">{cmd.label}</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">{cmd.category}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
