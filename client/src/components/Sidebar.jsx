import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Building, Clock,
  CalendarDays, MessageSquare, UserPlus, LogOut,
  ChevronDown, Crown, Users, Plus, Check, ShieldAlert, X
} from 'lucide-react';

const mainNav = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Projects', path: '/projects', icon: FolderKanban },
  { label: 'Tasks Board', path: '/tasks', icon: CheckSquare },
  { label: 'Departments', path: '/departments', icon: Building },
];

const hrNav = [
  { label: 'Attendance', path: '/attendance', icon: Clock },
  { label: 'Leave Requests', path: '/leaves', icon: CalendarDays },
  { label: 'Realtime Chat', path: '/chat', icon: MessageSquare },
  { label: 'Members', path: '/members', icon: UserPlus },
];

export default function Sidebar({ isMobileMenuOpen, onCloseMobileMenu }) {
  const { user, activeCompany, companies, switchCompany, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [companyOpen, setCompanyOpen] = useState(false);
  const companyRef = useRef(null);

  // Close mobile sidebar on route change
  useEffect(() => {
    if (onCloseMobileMenu) onCloseMobileMenu();
  }, [location.pathname, onCloseMobileMenu]);

  // Click outside company switcher dropdown
  useEffect(() => {
    const handler = (e) => {
      if (companyRef.current && !companyRef.current.contains(e.target)) setCompanyOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const ownedCompanies = companies.filter((c) => c.companies?.owner_id === user?.id || c.role === 'OWNER');
  const joinedCompanies = companies.filter((c) => c.companies?.owner_id !== user?.id && c.role !== 'OWNER');

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Mobile Drawer Close Header */}
      <div className="lg:hidden flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
        <span className="text-sm font-extrabold text-slate-900">WorkSphere Menu</span>
        <button
          onClick={onCloseMobileMenu}
          className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Workspace Switcher Card */}
      <div className="p-2 mb-2" ref={companyRef}>
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 px-2">Active Workspace</p>
        {activeCompany ? (
          <div className="relative">
            <button
              onClick={() => setCompanyOpen((v) => !v)}
              className="w-full flex items-center justify-between p-3 rounded-2xl transition-all bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/80"
            >
              <div className="flex items-center space-x-3 truncate">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 bg-slate-900 text-white">
                  {activeCompany.name?.charAt(0).toUpperCase()}
                </div>
                <div className="text-left truncate">
                  <p className="text-sm font-bold truncate text-slate-900 leading-none">
                    {activeCompany.name}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1 font-mono leading-none">
                    ID: {activeCompany.unique_id}
                  </p>
                </div>
              </div>
              <ChevronDown
                className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200"
                style={{ transform: companyOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>

            {/* Switcher Dropdown */}
            {companyOpen && (
              <div className="absolute left-0 top-full mt-2 w-full rounded-2xl p-2 z-50 animate-fade-in shadow-2xl bg-white border border-slate-200">
                {ownedCompanies.length > 0 && (
                  <div className="mb-2">
                    <div className="flex items-center space-x-1.5 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-600">
                      <Crown className="w-3.5 h-3.5" />
                      <span>My Companies</span>
                    </div>
                    {ownedCompanies.map((c) => {
                      const comp = c.companies;
                      if (!comp) return null;
                      const isActive = activeCompany?.id === comp.id;
                      return (
                        <button
                          key={comp.id}
                          onClick={() => { switchCompany(comp); setCompanyOpen(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                            isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <span className="truncate">{comp.name}</span>
                          {isActive && <Check className="w-4 h-4 text-[#3f6212]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {joinedCompanies.length > 0 && (
                  <div className="mb-2">
                    <div className="flex items-center space-x-1.5 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3f6212]">
                      <Users className="w-3.5 h-3.5" />
                      <span>Joined Workspaces</span>
                    </div>
                    {joinedCompanies.map((c) => {
                      const comp = c.companies;
                      if (!comp) return null;
                      const isActive = activeCompany?.id === comp.id;
                      return (
                        <button
                          key={comp.id}
                          onClick={() => { switchCompany(comp); setCompanyOpen(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                            isActive ? 'bg-[#a3e635]/20 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <span className="truncate">{comp.name}</span>
                          <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                            {c.role || 'Member'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <hr className="my-2 border-slate-100" />
                <button
                  onClick={() => { navigate('/companies/new'); setCompanyOpen(false); }}
                  className="w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-bold text-[#3f6212] hover:bg-[#a3e635]/20 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create New Company</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => navigate('/companies/new')}
            className="ws-btn-primary w-full py-2.5"
          >
            Create Company
          </button>
        )}
      </div>

      {/* Navigation Links Container */}
      <nav className="flex-1 overflow-y-auto px-2 space-y-6">
        {/* Main Dashboards Section */}
        <div>
          <p className="px-3 pb-2 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
            Dashboards
          </p>
          <div className="space-y-1">
            {mainNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-3 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all duration-200 ${
                      isActive 
                        ? 'bg-slate-900 text-white shadow-md' 
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        {/* HR & Operations Section */}
        <div>
          <p className="px-3 pb-2 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
            Operations
          </p>
          <div className="space-y-1">
            {hrNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-3 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all duration-200 ${
                      isActive 
                        ? 'bg-slate-900 text-white shadow-md' 
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </nav>

      {/* User Actions & Sign Out Footer */}
      <div className="p-2 border-t border-slate-100 space-y-1.5 mt-auto shrink-0">
        {user?.system_role === 'SUPER_ADMIN' && (
          <button
            onClick={() => navigate('/superadmin')}
            className="w-full flex items-center justify-center space-x-2 py-2 rounded-2xl text-xs font-extrabold text-amber-700 bg-amber-100/80 hover:bg-amber-200/80 transition"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Admin Console</span>
          </button>
        )}

        <button
          onClick={logout}
          className="w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-all"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Floating Sidebar Pod */}
      <aside className="hidden lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col lg:h-[calc(100vh-98px)] lg:sticky lg:top-[88px] lg:m-3 lg:bg-white lg:rounded-3xl lg:border lg:border-slate-200/60 lg:shadow-xs lg:p-3 lg:z-20">
        {sidebarContent}
      </aside>

      {/* Mobile & iPad Slide-over Drawer */}
      {isMobileMenuOpen && (
        <aside className="lg:hidden fixed inset-y-0 left-0 z-50 w-[280px] bg-white p-4 shadow-2xl flex flex-col border-r border-slate-200 animate-fade-in">
          {sidebarContent}
        </aside>
      )}
    </>
  );
}