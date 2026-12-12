import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LogOut, ChevronDown, Crown, Users, Plus, Check, ShieldAlert, X,
  User, BadgeCheck
} from 'lucide-react';
import { Mark } from './Brand';
import { SECTIONS } from '../utils/sections';
import {
  HomeIcon, GoalsIcon, ProjectsIcon, TasksIcon, ReviewIcon,
  AttendanceIcon, ChatIcon, PeopleIcon, SettingsIcon
} from './Icons';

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

// One place per thing. Items with `section` cover every tab in that section (utils/sections.js).
const MAIN_NAV = [
  { label: 'Home', path: '/dashboard', icon: HomeIcon, section: 'home' },
  { label: 'My work', path: '/tasks', icon: TasksIcon, tourClass: 'tour-tasks' },
  { label: 'Goals', path: '/okrs', icon: GoalsIcon, tourClass: 'tour-okrs' },
  { label: 'Projects', path: '/projects', icon: ProjectsIcon, tourClass: 'tour-projects' },
  { label: 'Inbox', path: '/notifications', icon: ReviewIcon, section: 'inbox', badge: 'notifications' },
];
const TEAM_NAV = [
  { label: 'People', path: '/members', icon: PeopleIcon, section: 'people', tourClass: 'tour-members' },
  { label: 'Time', path: '/attendance', icon: AttendanceIcon, section: 'time' },
  { label: 'Chat', path: '/chat', icon: ChatIcon, tourClass: 'tour-chat' },
];
const SETTINGS_NAV = { label: 'Settings', path: '/company-profile', icon: SettingsIcon, section: 'settings', badge: 'verify', tourClass: 'tour-verify' };

const isActivePath = (item, pathname) => {
  const paths = item.section ? SECTIONS[item.section].map((tab) => tab.path) : [item.path];
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
};

function NavItem({ item, active, unreadCount, verifyPending }) {
  const Icon = item.icon;
  const count = item.badge === 'notifications' ? unreadCount : item.badge === 'verify' ? verifyPending : 0;
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      data-active={active ? 'true' : undefined}
      className={`relative z-10 flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors duration-150 ${
        active ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
      } ${item.tourClass || ''}`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className="flex-1 truncate">{item.label}</span>
      {count > 0 && (
        <span className="rounded-full border border-slate-300 bg-white px-1.5 text-[10px] font-semibold text-slate-900">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

/* ---------- Workspace switcher: full-width dropdown button ---------- */
function WorkspaceSwitcher({ onNavigate }) {
  const { activeCompany, companies, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const ownedCompanies = companies.filter(c => c.role === 'OWNER');
  const joinedCompanies = companies.filter(c => c.role !== 'OWNER');

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const goCreate = () => { navigate('/companies/new'); setOpen(false); if (onNavigate) onNavigate(); };

  return (
    <div className="relative px-2 pt-2 pb-1" ref={ref}>
      {activeCompany ? (
        <button
          onClick={() => setOpen(v => !v)}
          className="w-full flex items-center gap-2.5 p-2 rounded-xl transition-colors hover:bg-slate-50 tour-company border border-transparent hover:border-slate-200"
        >
          <div className="relative shrink-0">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs bg-slate-900 text-white overflow-hidden">
              {activeCompany.logo ? (
                <img src={activeCompany.logo} alt="" className="w-full h-full object-cover" />
              ) : (
                <span>{getInitials(activeCompany.name, 'C')}</span>
              )}
            </div>
            {activeCompany.is_verified && (
              <span className="absolute -bottom-1 -right-1 bg-white rounded-full p-px">
                <BadgeCheck className="w-3 h-3 text-emerald-500" />
              </span>
            )}
          </div>
          <div className="text-left truncate flex-1">
            <p className="text-[13px] font-bold truncate text-slate-900 leading-tight">{activeCompany.name || 'Company'}</p>
          </div>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ease-in-out"
            style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
          />
        </button>
      ) : (
        <button onClick={goCreate} className="ws-btn-primary w-full py-2.5 text-xs tour-company">
          <Plus className="w-3.5 h-3.5" />
          Create Company
        </button>
      )}

      {open && (
        <div className="absolute left-2 right-2 top-full mt-1 rounded-xl p-1.5 z-50 shadow-lg bg-white border border-slate-200/80">
          {ownedCompanies.length > 0 && (
            <div className="mb-1.5">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-600">
                <Crown className="w-3 h-3" />
                <span>My Companies</span>
              </div>
              {ownedCompanies.map(c => {
                const comp = c.companies;
                if (!comp) return null;
                const isActive = activeCompany?.id === comp.id;
                return (
                  <button
                    key={comp.id}
                    onClick={() => { switchCompany(comp); setOpen(false); }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${isActive ? 'bg-brand/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{comp.name}</span>
                      {comp.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    {isActive && <Check className="w-3.5 h-3.5 text-brand-ink shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
          {joinedCompanies.length > 0 && (
            <div className="mb-1.5">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-brand-ink">
                <Users className="w-3 h-3" />
                <span>Joined</span>
              </div>
              {joinedCompanies.map(c => {
                const comp = c.companies;
                if (!comp) return null;
                const isActive = activeCompany?.id === comp.id;
                return (
                  <button
                    key={comp.id}
                    onClick={() => { switchCompany(comp); setOpen(false); }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${isActive ? 'bg-brand/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{comp.name}</span>
                      {comp.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <span className="text-[9px] bg-brand/20 text-brand-ink font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider shrink-0">{c.role}</span>
                  </button>
                );
              })}
            </div>
          )}
          <hr className="my-1 border-slate-100" />
          <button
            onClick={goCreate}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-brand-ink hover:bg-brand/20 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Company</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Account menu: single button, popover with Profile/Admin/Sign out ---------- */
function AccountMenu({ onNavigate }) {
  const { user, logout, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const go = (path) => { navigate(path); setOpen(false); if (onNavigate) onNavigate(); };
  const handleLogout = async () => {
    setOpen(false);
    if (onNavigate) onNavigate();
    await logout();
  };

  const name = getDisplayName(user, 'User');

  return (
    <div className="relative px-2 pb-2 pt-1 border-t border-slate-100" ref={ref}>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-2.5 p-2 mt-1 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200"
      >
        <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-[11px] shrink-0 overflow-hidden">
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <span>{getInitials(name)}</span>
          )}
        </div>
        <div className="text-left truncate flex-1">
          <p className="text-[13px] font-bold truncate text-slate-900 leading-tight">{name}</p>
          <p className="text-[10px] font-semibold text-slate-400 leading-tight truncate">{user?.email || 'View account'}</p>
        </div>
        <ChevronDown
          className="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200"
          style={{ transform: open ? 'rotate(0deg)' : 'rotate(180deg)' }}
        />
      </button>

      {open && (
        <div className="absolute left-2 right-2 bottom-full mb-1 rounded-xl p-1.5 z-50 shadow-lg bg-white border border-slate-200/80">
          {isSuperAdmin && (
            <button
              onClick={() => go('/superadmin')}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-extrabold text-amber-700 hover:bg-amber-100/80 transition-colors"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Admin Console
            </button>
          )}
          <button
            onClick={() => go('/profile')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <User className="w-4 h-4 shrink-0" />
            Profile
          </button>
          <hr className="my-1 border-slate-100" />
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Shared sidebar body (used by both desktop and mobile) ---------- */
function SidebarBody({ onClose, isMobile, unreadCount, verifyPending }) {
  const { pathname } = useLocation();
  const navRef = useRef(null);
  const [marker, setMarker] = useState(null);

  // The grey marker behind the current item slides to it.
  useLayoutEffect(() => {
    const current = navRef.current?.querySelector('[data-active]');
    setMarker(current ? { top: current.offsetTop, height: current.offsetHeight } : null);
  }, [pathname]);

  const item = (entry) => (
    <NavItem key={entry.path} item={entry} active={isActivePath(entry, pathname)} unreadCount={unreadCount} verifyPending={verifyPending} />
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-4 pb-1">
        <Link to="/dashboard" className="flex items-center gap-2.5 text-slate-900">
          <Mark className="w-7" />
          <span className="text-[15px] font-semibold tracking-tight">WorkSphere</span>
        </Link>
        {isMobile && (
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <WorkspaceSwitcher onNavigate={onClose} />

      <nav ref={navRef} aria-label="Main" className="relative flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2 scrollbar-thin" data-lenis-prevent>
        {marker && (
          <span
            aria-hidden="true"
            className="absolute left-3 right-3 top-0 rounded-lg bg-slate-100 transition-[transform,height] duration-300 ease-ws"
            style={{ transform: `translateY(${marker.top}px)`, height: marker.height }}
          />
        )}
        {MAIN_NAV.map(item)}
        <p className="px-2.5 pt-5 pb-1.5 text-[11px] font-medium text-slate-400">Team</p>
        {TEAM_NAV.map(item)}
        <div className="flex-1" />
        {item(SETTINGS_NAV)}
      </nav>

      <AccountMenu onNavigate={onClose} />
    </div>
  );
}

export default function Sidebar({ isMobileMenuOpen, onCloseMobileMenu }) {
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [verifyPending, setVerifyPending] = useState(0);

  useEffect(() => {
    if (onCloseMobileMenu) onCloseMobileMenu();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e) => {
      if (typeof e.detail?.unread === 'number') setUnreadCount(e.detail.unread);
      if (typeof e.detail?.verifyPending === 'number') setVerifyPending(e.detail.verifyPending);
    };
    window.addEventListener('ws:notification-counts', handler);
    return () => window.removeEventListener('ws:notification-counts', handler);
  }, []);

  const sharedProps = { unreadCount, verifyPending };

  return (
    <>
      {/* Desktop: persistent full sidebar, fixed width, no hover-resize */}
      <aside className="hidden lg:flex flex-col w-[240px] h-full bg-white border-r border-slate-200 z-30 shrink-0">
        <SidebarBody isMobile={false} {...sharedProps} />
      </aside>

      {/* Mobile Drawer Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 z-40 bg-slate-900/40 transition-opacity duration-300 ease-in-out ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCloseMobileMenu}
        aria-hidden="true"
      />

      {/* Mobile Slide-over Drawer */}
      <aside
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-[280px] bg-white shadow-2xl flex flex-col border-r border-slate-200 transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarBody onClose={onCloseMobileMenu} isMobile {...sharedProps} />
      </aside>
    </>
  );
}