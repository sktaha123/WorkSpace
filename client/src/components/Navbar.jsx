import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Search, Menu, BadgeCheck, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CommandPalette from './CommandPalette';
import NotificationCenter from './NotificationCenter';
import API from '../services/api';
import worksphereLogo from '../assets/worksphere.png';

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

export default function Navbar({ onMobileMenuToggle }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  // Global Search state
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [companyResults, setCompanyResults] = useState([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);
  const debounceRef = useRef(null);

  const handleSearchChange = (query) => {
    setUserQuery(query);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const q = query?.trim();
    if (!q) {
      setUserResults([]);
      setCompanyResults([]);
      setIsSearchOpen(false);
      return;
    }

    setSearching(true);
    setIsSearchOpen(true);

    debounceRef.current = setTimeout(async () => {
      try {
        const [userRes, companyRes] = await Promise.all([
          API.get(`/users/search?q=${encodeURIComponent(q)}`),
          API.get(`/companies/search?q=${encodeURIComponent(q)}`),
        ]);
        setUserResults(userRes.data.success ? (userRes.data.users || []) : []);
        setCompanyResults(companyRes.data.success ? (companyRes.data.companies || []) : []);
      } catch (err) {
        console.error('Navbar search error:', err);
      } finally {
        setSearching(false);
      }
    }, 250);
  };

  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const hasResults = userResults.length > 0 || companyResults.length > 0;

  return (
    <>
      <header className="h-18 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0 bg-white/80 backdrop-blur-md border-b border-slate-200/60">
        {/* Left: Mobile Menu Toggle & Logo */}
        <div className="flex items-center space-x-3">
          <button
            onClick={onMobileMenuToggle}
            className="lg:hidden p-2 rounded-xl  hover:bg-slate-200 text-slate-700 transition"
            aria-label="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div
            onClick={() => navigate('/dashboard')}
            className="flex items-center cursor-pointer hover:opacity-85 transition-opacity"
            title="Home"
          >
            <img
              src={worksphereLogo}
              alt="WorkSphere Logo"
              className="h-9 w-auto object-contain"
            />
          </div>
        </div>

        {/* Center: Live Global Search Bar (Users + Companies) */}
        <div className="flex-1 max-w-md mx-4 relative hidden md:block" ref={searchRef}>
          <div className="relative flex items-center bg-slate-100/90 hover:bg-slate-200/60 border border-slate-200/80 rounded-full px-3.5 py-1.5 transition-all text-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
            <input
              type="text"
              value={userQuery}
              onChange={e => handleSearchChange(e.target.value)}
              onFocus={() => userQuery.trim() && setIsSearchOpen(true)}
              placeholder="Search users and companies..."
              aria-label="Search users and companies"
              className="bg-transparent border-none outline-none text-slate-900 placeholder:text-slate-400 w-full text-xs font-medium"
            />
            <button
              onClick={() => setIsCommandOpen(true)}
              className="ml-2 text-[9px] bg-white border border-slate-200 text-slate-400 font-bold px-1.5 py-0.5 rounded shadow-2xs shrink-0 hover:text-slate-700"
              title="Command Palette"
            >
              ⌘K
            </button>
          </div>

          {/* Combined Search Dropdown */}
          {isSearchOpen && (
            <div className="absolute left-0 top-full mt-2 w-full bg-white rounded-2xl p-2 shadow-2xl border border-slate-200 z-50 animate-fade-in max-h-96 overflow-y-auto scrollbar-thin">
              {searching ? (
                <div className="py-4 text-center text-slate-400 text-xs font-medium">Searching...</div>
              ) : !hasResults ? (
                <div className="py-4 text-center text-slate-400 text-xs font-medium">No results for "{userQuery}"</div>
              ) : (
                <div className="space-y-1">
                  {/* Users Section */}
                  {userResults.length > 0 && (
                    <div>
                      <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        People
                      </p>
                      {userResults.map((u) => (
                        <div
                          key={u.id}
                          onClick={() => {
                            setIsSearchOpen(false);
                            setUserQuery('');
                            navigate(`/users/${u.username}`);
                          }}
                          className="p-2.5 rounded-xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                              {u.avatar_url ? (
                                <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <span>{getInitials(u.name || u.username || u.email, 'U')}</span>
                              )}
                            </div>
                            <div className="min-w-0 text-xs">
                              <p className="font-extrabold text-slate-900 truncate">{getDisplayName(u, 'User')}</p>
                              <p className="text-[10px] font-mono text-slate-500 truncate">@{u.username || u.email?.split('@')[0] || 'user'}</p>
                            </div>
                          </div>
                          <span className={`ws-badge text-[9px] ${u.is_public ? 'ws-badge-neon' : 'ws-badge-gray'}`}>
                            {u.is_public ? 'Public' : 'Private'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Companies Section */}
                  {companyResults.length > 0 && (
                    <div className={userResults.length > 0 ? 'pt-1 border-t border-slate-100 mt-1' : ''}>
                      <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Companies
                      </p>
                      {companyResults.map((c) => (
                        <div
                          key={c.id}
                          onClick={() => {
                            setIsSearchOpen(false);
                            setUserQuery('');
                            navigate(`/companies/${c.id}`);
                          }}
                          className="p-2.5 rounded-xl hover:bg-slate-100 cursor-pointer flex items-center justify-between gap-3 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Company logo / avatar with verified tick */}
                            <div className="relative shrink-0">
                              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden">
                                {c.logo ? (
                                  <img src={c.logo} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <Building2 className="w-4 h-4 text-white/80" />
                                )}
                              </div>
                              {c.is_verified && (
                                <span className="absolute -bottom-1 -right-1 bg-white rounded-full p-px shadow-sm">
                                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 text-xs">
                              <div className="flex items-center gap-1">
                                <p className="font-extrabold text-slate-900 truncate">{c.name}</p>
                              </div>
                              <p className="text-[10px] text-slate-500 truncate">{c.industry || 'Company'}{c.city ? ` · ${c.city}` : ''}</p>
                            </div>
                          </div>

                          {c.is_verified ? (
                            <span className="ws-badge text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                              <BadgeCheck className="w-2.5 h-2.5" />
                              Verified
                            </span>
                          ) : (
                            <span className="ws-badge ws-badge-gray text-[9px]">Unverified</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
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

          {/* Centralized Notification Center */}
          <NotificationCenter />

          {/* User Avatar */}
          <div
            onClick={() => navigate('/profile')}
            className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center font-bold text-xs text-white cursor-pointer hover:ring-2 hover:ring-brand transition-all overflow-hidden shrink-0"
            title="Profile"
          >
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              <span>{getInitials(user?.name || user?.username || user?.email, 'U')}</span>
            )}
          </div>
        </div>
      </header>

      {/* Global Command Palette */}
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
    </>
  );
}
