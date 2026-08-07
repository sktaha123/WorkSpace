import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Building, Clock,
  CalendarDays, MessageSquare, UserPlus, LogOut,
  ChevronDown, Crown, Users, Plus, Check, ShieldAlert, X,
  PanelLeftClose, PanelLeft, User, Bell, BadgeCheck, ShieldCheck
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
    items: [
      { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Projects', path: '/projects', icon: FolderKanban, tourClass: 'tour-projects' },
      { label: 'Tasks Board', path: '/tasks', icon: CheckSquare, tourClass: 'tour-tasks' },
      { label: 'Task Verifications', path: '/verifications', icon: ShieldCheck, roles: ['OWNER', 'ADMIN', 'MANAGER'] },
      { label: 'Departments', path: '/departments', icon: Building },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Attendance', path: '/attendance', icon: Clock },
      { label: 'Leave Requests', path: '/leaves', icon: CalendarDays },
      { label: 'Realtime Chat', path: '/chat', icon: MessageSquare, tourClass: 'tour-chat' },
      { label: 'Members', path: '/members', icon: UserPlus, tourClass: 'tour-members' },
    ],
  },
  {
    label: 'Company',
    items: [
      { label: 'Company Profile', path: '/company-profile', icon: BadgeCheck },
      { label: 'Verification', path: '/company-verification', icon: ShieldCheck, badge: 'verify', tourClass: 'tour-verify' },
      { label: 'Notifications', path: '/notifications', icon: Bell, badge: 'notifications' },
    ],
  },
];

function NavItem({ item, collapsed, unreadCount, verifyPending }) {
  const Icon = item.icon;
  const showNotifBadge = item.badge === 'notifications' && unreadCount > 0;
  const showVerifyBadge = item.badge === 'verify' && verifyPending > 0;
  return (
    <NavLink
      to={item.path}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-bold transition-colors duration-200 group relative ${
          isActive
            ? 'bg-slate-900 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
        } ${collapsed ? 'justify-center px-0' : ''} ${item.tourClass || ''}`
      }
    >
      <span className="relative shrink-0">
        <Icon className="w-4 h-4" />
        {(showNotifBadge || showVerifyBadge) && (
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white" />
        )}
      </span>
      {!collapsed && (
        <span className="truncate flex-1">{item.label}</span>
      )}
      {!collapsed && showNotifBadge && (
        <span className="ml-auto text-[9px] font-extrabold bg-red-500 text-white px-1.5 py-0.5 rounded-full">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
      {!collapsed && showVerifyBadge && (
        <span className="ml-auto text-[9px] font-extrabold bg-amber-500 text-white px-1.5 py-0.5 rounded-full">
          {verifyPending}
        </span>
      )}
    </NavLink>
  );
}

function SidebarContent({ collapsed, setCollapsed, onClose, isMobile, unreadCount, verifyPending }) {
  const { user, activeCompany, companies, switchCompany, logout, userRole, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [companyOpen, setCompanyOpen] = useState(false);
  const companyRef = useRef(null);

  const ownedCompanies = companies.filter(c => c.role === 'OWNER');
  const joinedCompanies = companies.filter(c => c.role !== 'OWNER');

  useEffect(() => {
    const handler = (e) => {
      if (companyRef.current && !companyRef.current.contains(e.target)) setCompanyOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = async () => {
    if (onClose) onClose();
    await logout();
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header: Logo + Collapse toggle */}
      <div className={`flex items-center shrink-0 px-3 py-3 mb-1 transition-all duration-300 ${collapsed ? 'justify-center' : 'justify-between'}`}>
        {!collapsed && (
          <div
            className="flex items-center gap-2.5 cursor-pointer"
            onClick={() => { navigate('/dashboard'); if (onClose) onClose(); }}
          >
            
          </div>
        )}

        {/* Mobile close / Desktop collapse */}
        {isMobile ? (
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(v => !v)}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Workspace Switcher */}
      {!collapsed && (
        <div className="px-2 mb-3" ref={companyRef}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5 px-2">Company</p>
          {activeCompany ? (
            <div className="relative">
              <button
                onClick={() => setCompanyOpen(v => !v)}
                className="w-full flex items-center justify-between p-2.5 rounded-2xl transition-colors bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/80 tour-company"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <div className="relative shrink-0">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center font-black text-xs bg-slate-900 text-white overflow-hidden">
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
                  <div className="text-left truncate">
                    <p className="text-xs font-bold truncate text-slate-900 leading-none">{activeCompany.name || 'Company'}</p>
                  </div>
                </div>
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-300 ease-in-out"
                  style={{ transform: companyOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                />
              </button>

              {companyOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-full rounded-2xl p-2 z-50 transition-all duration-200 shadow-xl bg-white border border-slate-200">
                  {ownedCompanies.length > 0 && (
                    <div className="mb-2">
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
                            onClick={() => { switchCompany(comp); setCompanyOpen(false); }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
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
                    <div className="mb-2">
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
                            onClick={() => { switchCompany(comp); setCompanyOpen(false); }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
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
                  <hr className="my-1.5 border-slate-100" />
                  <button
                    onClick={() => { navigate('/companies/new'); setCompanyOpen(false); if (onClose) onClose(); }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#3f6212] hover:bg-[#a3e635]/20 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create New Company</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => { navigate('/companies/new'); if (onClose) onClose(); }}
              className="ws-btn-primary w-full py-2.5 text-xs tour-company"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Company
            </button>
          )}
        </div>
      )}

      {/* Collapsed avatar view */}
      {collapsed && activeCompany && (
        <div className="px-2 mb-3 flex justify-center">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs bg-slate-900 text-white cursor-pointer"
            title={activeCompany.name}
          >
            {getInitials(activeCompany.name || 'Company', 'C')}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 space-y-5 scrollbar-thin">
        {NAV_GROUPS.map(group => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                {group.label}
              </p>
            )}
            {collapsed && <div className="border-t border-slate-100 mb-2" />}
            <div className="space-y-0.5">
              {group.items.map(item => {
                if (item.roles && !item.roles.includes(userRole || '') && !isSuperAdmin) {
                  return null;
                }
                return (
                  <NavItem
                    key={item.path}
                    item={item}
                    collapsed={collapsed}
                    unreadCount={unreadCount}
                    verifyPending={verifyPending}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className={`p-2 border-t border-slate-100 space-y-1 mt-auto shrink-0 ${collapsed ? 'flex flex-col items-center' : ''}`}>
        {user?.system_role === 'SUPER_ADMIN' && (
          <button
            onClick={() => { navigate('/superadmin'); if (onClose) onClose(); }}
            title={collapsed ? 'Admin Console' : undefined}
            className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-extrabold text-amber-700 bg-amber-100/80 hover:bg-amber-200/80 transition-colors ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Admin Console</span>}
          </button>
        )}

        <button
          onClick={() => { navigate('/profile'); if (onClose) onClose(); }}
          title={collapsed ? 'Profile' : undefined}
          className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
        >
          <User className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Profile</span>}
        </button>

        <button
          onClick={handleLogout}
          title={collapsed ? 'Sign Out' : undefined}
          className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({ isMobileMenuOpen, onCloseMobileMenu }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('ws_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const location = useLocation();

  // Unread notification count for badge
  const [unreadCount, setUnreadCount] = useState(0);
  const [verifyPending, setVerifyPending] = useState(0);

  useEffect(() => {
    try { localStorage.setItem('ws_sidebar_collapsed', collapsed); } catch { /* noop */ }
  }, [collapsed]);

  useEffect(() => {
    if (onCloseMobileMenu) onCloseMobileMenu();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen for unread count updates from NotificationCenter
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
      {/* Desktop Sidebar with Smooth Easing */}
      <aside
        className={`hidden lg:flex flex-col h-[calc(100vh-74px)] sticky top-[74px] bg-white border-r border-slate-200/60 shadow-xs z-20 transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden shrink-0 ${
          collapsed ? 'w-[64px]' : 'w-[240px]'
        }`}
      >
        <div className="flex flex-col h-full p-2">
          <SidebarContent collapsed={collapsed} setCollapsed={setCollapsed} isMobile={false} {...sharedProps} />
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCloseMobileMenu}
        aria-hidden="true"
      />

      {/* Mobile Slide-over Drawer with Smooth Easing */}
      <aside
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-[280px] bg-white p-3 shadow-2xl flex flex-col border-r border-slate-200 transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent collapsed={false} setCollapsed={setCollapsed} onClose={onCloseMobileMenu} isMobile {...sharedProps} />
      </aside>
    </>
  );
}