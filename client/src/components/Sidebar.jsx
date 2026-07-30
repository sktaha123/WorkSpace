import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Building, Clock,
  CalendarDays, MessageSquare, UserPlus, LogOut,
  ChevronDown, Crown, Users, Plus, Check, ShieldAlert, X,
  PanelLeftClose, PanelLeft, User
} from 'lucide-react';

const NAV_GROUPS = [
  {
    label: 'Dashboards',
    items: [
      { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Projects', path: '/projects', icon: FolderKanban },
      { label: 'Tasks Board', path: '/tasks', icon: CheckSquare },
      { label: 'Departments', path: '/departments', icon: Building },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Attendance', path: '/attendance', icon: Clock },
      { label: 'Leave Requests', path: '/leaves', icon: CalendarDays },
      { label: 'Realtime Chat', path: '/chat', icon: MessageSquare },
      { label: 'Members', path: '/members', icon: UserPlus },
    ],
  },
];

function NavItem({ item, collapsed }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.path}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-bold transition-all duration-200 group relative ${
          isActive
            ? 'bg-slate-900 text-white shadow-md'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90'
        } ${collapsed ? 'justify-center' : ''}`
      }
    >
      <Icon className="w-4 h-4 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

function SidebarContent({ collapsed, setCollapsed, onClose, isMobile }) {
  const { user, activeCompany, companies, switchCompany, logout } = useAuth();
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
      <div className={`flex items-center shrink-0 px-3 py-3 mb-1 ${collapsed ? 'justify-center' : 'justify-between'}`}>
        {!collapsed && (
          <div
            className="flex items-center gap-2.5 cursor-pointer group"
            onClick={() => { navigate('/dashboard'); if (onClose) onClose(); }}
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm text-slate-950 bg-[#a3e635] shadow-[0_2px_8px_rgba(163,230,53,0.35)] group-hover:scale-105 transition-transform shrink-0">
              W
            </div>
            <span className="font-extrabold text-slate-900 text-sm tracking-tight">WorkSphere</span>
          </div>
        )}

        {/* Mobile close / Desktop collapse */}
        {isMobile ? (
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 transition"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(v => !v)}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Company Switcher */}
      {!collapsed && (
        <div className="px-2 mb-3" ref={companyRef}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5 px-2">Workspace</p>
          {activeCompany ? (
            <div className="relative">
              <button
                onClick={() => setCompanyOpen(v => !v)}
                className="w-full flex items-center justify-between p-2.5 rounded-2xl transition-all bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/80"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0 bg-slate-900 text-white">
                    {activeCompany.name?.charAt(0).toUpperCase()}
                  </div>
                  <div className="text-left truncate">
                    <p className="text-xs font-bold truncate text-slate-900 leading-none">{activeCompany.name}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono leading-none">ID: {activeCompany.unique_id}</p>
                  </div>
                </div>
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200"
                  style={{ transform: companyOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                />
              </button>

              {companyOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-full rounded-2xl p-2 z-50 animate-fade-in shadow-2xl bg-white border border-slate-200">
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
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                          >
                            <span className="truncate">{comp.name}</span>
                            {isActive && <Check className="w-3.5 h-3.5 text-[#3f6212]" />}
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
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                          >
                            <span className="truncate">{comp.name}</span>
                            <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">{c.role}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <hr className="my-1.5 border-slate-100" />
                  <button
                    onClick={() => { navigate('/companies/new'); setCompanyOpen(false); if (onClose) onClose(); }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#3f6212] hover:bg-[#a3e635]/20 transition"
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
              className="ws-btn-primary w-full py-2.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Company
            </button>
          )}
        </div>
      )}

      {/* Collapsed: company avatar only */}
      {collapsed && activeCompany && (
        <div className="px-2 mb-3 flex justify-center">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs bg-slate-900 text-white cursor-pointer hover:scale-105 transition-transform"
            title={activeCompany.name}
          >
            {activeCompany.name?.charAt(0).toUpperCase()}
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
              {group.items.map(item => (
                <NavItem key={item.path} item={item} collapsed={collapsed} />
              ))}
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
            className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-extrabold text-amber-700 bg-amber-100/80 hover:bg-amber-200/80 transition ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Admin Console</span>}
          </button>
        )}

        <button
          onClick={() => { navigate('/profile'); if (onClose) onClose(); }}
          title={collapsed ? 'Profile' : undefined}
          className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
        >
          <User className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Profile</span>}
        </button>

        <button
          onClick={handleLogout}
          title={collapsed ? 'Sign Out' : undefined}
          className={`flex items-center gap-2 py-2.5 rounded-2xl text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-all ${collapsed ? 'justify-center w-10 h-10 p-0' : 'px-3.5 w-full'}`}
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

  // Persist collapse state
  useEffect(() => {
    try { localStorage.setItem('ws_sidebar_collapsed', collapsed); } catch { /* noop */ }
  }, [collapsed]);

  // Close mobile menu on route change
  useEffect(() => {
    if (onCloseMobileMenu) onCloseMobileMenu();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col h-[calc(100vh-74px)] sticky top-[74px] bg-white border-r border-slate-200/60 shadow-xs z-20 transition-all duration-300 ease-in-out overflow-hidden shrink-0 ${
          collapsed ? 'w-[60px]' : 'w-[240px]'
        }`}
      >
        <div className="flex flex-col h-full p-2">
          <SidebarContent collapsed={collapsed} setCollapsed={setCollapsed} isMobile={false} />
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCloseMobileMenu}
        aria-hidden="true"
      />

      {/* Mobile Slide-over Drawer */}
      <aside
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-[280px] bg-white p-3 shadow-2xl flex flex-col border-r border-slate-200 transition-transform duration-300 ease-in-out ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent collapsed={false} setCollapsed={setCollapsed} onClose={onCloseMobileMenu} isMobile />
      </aside>
    </>
  );
}