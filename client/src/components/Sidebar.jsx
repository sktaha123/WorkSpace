import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Building, Clock,
  CalendarDays, MessageSquare, UserPlus, LogOut,
  ChevronDown, ChevronRight, Crown, Users, Plus, Check, ShieldAlert, X,
  User, Bell, BadgeCheck, ShieldCheck, Target
} from 'lucide-react';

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

const NAV_GROUPS = [
  {
    label: 'Dashboards',
    key: 'dashboards',
    items: [
      { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
      { label: 'OKRs', path: '/okrs', icon: Target, tourClass: 'tour-okrs' },
      { label: 'Projects', path: '/projects', icon: FolderKanban, tourClass: 'tour-projects' },
      { label: 'Tasks Board', path: '/tasks', icon: CheckSquare, tourClass: 'tour-tasks' },
      { label: 'Task Verifications', path: '/verifications', icon: ShieldCheck, roles: ['OWNER', 'ADMIN', 'MANAGER'] },
      { label: 'Departments', path: '/departments', icon: Building },
    ],
  },
  {
    label: 'Operations',
    key: 'operations',
    items: [
      { label: 'Attendance', path: '/attendance', icon: Clock },
      { label: 'Leave Requests', path: '/leaves', icon: CalendarDays },
      { label: 'Realtime Chat', path: '/chat', icon: MessageSquare, tourClass: 'tour-chat' },
      { label: 'Members', path: '/members', icon: UserPlus, tourClass: 'tour-members' },
    ],
  },
  {
    label: 'Company',
    key: 'company',
    items: [
      { label: 'Company Profile', path: '/company-profile', icon: BadgeCheck },
      { label: 'Verification', path: '/company-verification', icon: ShieldCheck, badge: 'verify', tourClass: 'tour-verify' },
      { label: 'Notifications', path: '/notifications', icon: Bell, badge: 'notifications' },
    ],
  },
];

/* ---------- Nav item: left accent bar instead of filled pill ---------- */
function NavItem({ item, unreadCount, verifyPending }) {
  const Icon = item.icon;
  const showNotifBadge = item.badge === 'notifications' && unreadCount > 0;
  const showVerifyBadge = item.badge === 'verify' && verifyPending > 0;
  return (
    <NavLink
      to={item.path}
      className={({ isActive }) =>
        `relative flex items-center gap-2.5 pl-3.5 pr-2.5 py-2 rounded-lg text-[13px] font-semibold transition-colors duration-150 ${
          isActive
            ? 'bg-[#a3e635]/15 text-slate-900'
            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
        } ${item.tourClass || ''}`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full transition-colors duration-150 ${
              isActive ? 'bg-[#3f6212]' : 'bg-transparent'
            }`}
          />
          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#3f6212]' : 'text-slate-400'}`} />
          <span className="truncate flex-1">{item.label}</span>
          {showNotifBadge && (
            <span className="text-[9px] font-extrabold bg-red-500 text-white px-1.5 py-0.5 rounded-full">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          {showVerifyBadge && (
            <span className="text-[9px] font-extrabold bg-amber-500 text-white px-1.5 py-0.5 rounded-full">
              {verifyPending}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/* ---------- Collapsible section ---------- */
function NavSection({ group, open, onToggle, unreadCount, verifyPending, userRole, isSuperAdmin }) {
  const visibleItems = group.items.filter(
    item => !item.roles || item.roles.includes(userRole || '') || isSuperAdmin
  );
  if (visibleItems.length === 0) return null;

  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors"
      >
        <ChevronRight
          className={`w-3 h-3 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
        />
        <span>{group.label}</span>
      </button>
      {open && (
        <div className="space-y-0.5 mt-0.5">
          {visibleItems.map(item => (
            <NavItem key={item.path} item={item} unreadCount={unreadCount} verifyPending={verifyPending} />
          ))}
        </div>
      )}
    </div>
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
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{comp.name}</span>
                      {comp.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    {isActive && <Check className="w-3.5 h-3.5 text-[#3f6212] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
          {joinedCompanies.length > 0 && (
            <div className="mb-1.5">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3f6212]">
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
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{comp.name}</span>
                      {comp.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider shrink-0">{c.role}</span>
                  </button>
                );
              })}
            </div>
          )}
          <hr className="my-1 border-slate-100" />
          <button
            onClick={goCreate}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-[#3f6212] hover:bg-[#a3e635]/20 transition-colors"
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
  const { userRole, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [openSections, setOpenSections] = useState({ dashboards: true, operations: true, company: true });

  const toggleSection = (key) => setOpenSections(s => ({ ...s, [key]: !s[key] }));

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {isMobile && (
        <div className="flex items-center justify-end px-2 pt-2">
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      <WorkspaceSwitcher onNavigate={onClose} />

      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-3 scrollbar-thin" data-lenis-prevent>
        {NAV_GROUPS.map(group => (
          <NavSection
            key={group.key}
            group={group}
            open={openSections[group.key]}
            onToggle={() => toggleSection(group.key)}
            unreadCount={unreadCount}
            verifyPending={verifyPending}
            userRole={userRole}
            isSuperAdmin={isSuperAdmin}
          />
        ))}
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
      <aside className="hidden lg:flex flex-col w-[248px] h-[calc(100vh-74px)] sticky top-[74px] bg-white border-r border-slate-200/60 shadow-xs z-30 shrink-0">
        <SidebarBody isMobile={false} {...sharedProps} />
      </aside>

      {/* Mobile Drawer Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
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