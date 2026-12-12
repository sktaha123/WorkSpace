import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgeCheck, BarChart3, Check, ChevronsUpDown, LogOut, PanelLeftClose, PanelLeftOpen, ShieldAlert, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { SECTIONS } from '../utils/sections';
import { Mark } from './Brand';
import Avatar from './ui/Avatar';
import AppearancePanel from './ui/AppearancePanel';
import {
  HomeIcon, GoalsIcon, ProjectsIcon, TasksIcon, ReviewIcon, BellIcon,
  AttendanceIcon, ChatIcon, PeopleIcon, SettingsIcon, SearchIcon, PlusIcon,
} from './Icons';

// The menu follows the work: plan it, do it, see the team. Each thing has exactly one place.
const GROUPS = [
  { items: [{ label: 'Home', path: '/dashboard', icon: HomeIcon, exact: true }] },
  {
    title: 'Plan',
    items: [
      { label: 'Goals', path: '/okrs', icon: GoalsIcon, tourClass: 'tour-okrs' },
      { label: 'Reports', path: '/dashboard/reports', icon: BarChart3 },
    ],
  },
  {
    title: 'Work',
    items: [
      { label: 'My work', path: '/tasks', icon: TasksIcon, tourClass: 'tour-tasks' },
      { label: 'Projects', path: '/projects', icon: ProjectsIcon, tourClass: 'tour-projects' },
      { label: 'Reviews', path: '/verifications', icon: ReviewIcon, badge: 'reviews', roles: ['OWNER', 'ADMIN', 'MANAGER'] },
    ],
  },
  {
    title: 'Team',
    items: [
      { label: 'People', path: '/members', icon: PeopleIcon, section: 'people', tourClass: 'tour-members' },
      { label: 'Time', path: '/attendance', icon: AttendanceIcon, section: 'time' },
      { label: 'Chat', path: '/chat', icon: ChatIcon, tourClass: 'tour-chat' },
    ],
  },
];
const FOOTER = [
  { label: 'Inbox', path: '/notifications', icon: BellIcon, section: 'inbox', badge: 'inbox' },
  { label: 'Settings', path: '/company-profile', icon: SettingsIcon, section: 'settings', tourClass: 'tour-verify' },
];

const isActive = (item, pathname) => {
  if (item.exact) return pathname === item.path;
  const paths = item.section ? SECTIONS[item.section].map((tab) => tab.path) : [item.path];
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
};

/** Closes a popover when the pointer goes elsewhere or Escape is pressed. */
function useDismiss() {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return { ref, open, setOpen };
}

const roleLabel = (role) => String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase());

function CompanySwitcher({ onNavigate, collapsed }) {
  const { activeCompany, companies, switchCompany, userRole } = useAuth();
  const navigate = useNavigate();
  const { ref, open, setOpen } = useDismiss();
  const create = () => { setOpen(false); onNavigate?.(); navigate('/companies/new'); };

  if (!activeCompany) {
    return (
      <button type="button" onClick={create} className={`ws-btn-primary tour-company w-full ${collapsed ? '!px-0' : ''}`} aria-label="Create a company" title={collapsed ? 'Create a company' : undefined}>
        <PlusIcon className="h-4 w-4" /> {!collapsed && 'Create a company'}
      </button>
    );
  }

  return (
    <div className="relative min-w-0 flex-1" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={collapsed ? `Switch company, now ${activeCompany.name}` : undefined} title={collapsed ? activeCompany.name : undefined} className={`tour-company flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-2 ${collapsed ? 'justify-center' : ''}`}>
        <Avatar name={activeCompany.name} src={activeCompany.logo} size="md" square />
        <span className={collapsed ? 'hidden' : 'min-w-0 flex-1'}>
          <span className="flex items-center gap-1 text-[13.5px] font-semibold text-fg">
            <span className="truncate">{activeCompany.name}</span>
            {activeCompany.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-ok" aria-label="Verified company" />}
          </span>
          <span className="block text-[11px] text-fg-3">{roleLabel(userRole)}</span>
        </span>
        {!collapsed && <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-fg-3" />}
      </button>

      {open && (
        <div className={`absolute z-50 ${collapsed ? 'left-full top-0 ml-3 w-56' : 'left-0 right-0 top-full mt-1'} rounded-xl border border-line-strong bg-surface p-1 shadow-pop animate-slide-down`}>
          <p className="px-2 py-1.5 text-[11px] text-fg-3">Your companies</p>
          <div className="max-h-64 overflow-y-auto" data-lenis-prevent>
            {companies.map(({ companies: company, role }) => company && (
              <button
                key={company.id}
                type="button"
                onClick={() => { switchCompany(company); setOpen(false); onNavigate?.(); }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2"
              >
                <Avatar name={company.name} src={company.logo} size="sm" square />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-fg">{company.name}</span>
                  <span className="block text-[11px] text-fg-3">{roleLabel(role)}</span>
                </span>
                {activeCompany.id === company.id && <Check className="h-4 w-4 shrink-0 text-accent-text" aria-label="Current" />}
              </button>
            ))}
          </div>
          <button type="button" onClick={create} className="mt-1 flex w-full items-center gap-2 border-t border-line px-2 py-2 text-[13px] text-fg-2 hover:text-fg">
            <PlusIcon className="h-4 w-4" /> Create a company
          </button>
        </div>
      )}
    </div>
  );
}

function AccountMenu({ onNavigate, collapsed }) {
  const { user, logout, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const { ref, open, setOpen } = useDismiss();
  const name = user?.name || user?.username || user?.email || 'Account';
  const go = (path) => { setOpen(false); onNavigate?.(); navigate(path); };

  return (
    <div className="relative border-t border-line p-2" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={collapsed ? `Account menu for ${name}` : undefined} title={collapsed ? name : undefined} className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-2 ${collapsed ? 'justify-center' : ''}`}>
        <Avatar name={name} src={user?.avatar_url} size="sm" />
        {!collapsed && <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">{name}</span>}
        {!collapsed && <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-fg-3" />}
      </button>
      {open && (
        <div className={`absolute z-50 ${collapsed ? 'bottom-2 left-full ml-1 w-60' : 'bottom-full left-2 right-2 mb-1'} rounded-xl border border-line-strong bg-surface p-1 shadow-pop animate-slide-down`}>
          <p className="truncate px-2.5 py-1.5 text-[11px] text-fg-3">{user?.email}</p>
          <div className="border-y border-line"><AppearancePanel /></div>
          {isSuperAdmin && (
            <button type="button" onClick={() => go('/superadmin')} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-warn hover:bg-warn-soft">
              <ShieldAlert className="h-4 w-4" /> Admin console
            </button>
          )}
          <button type="button" onClick={() => go('/profile')} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-fg-2 hover:bg-surface-2">
            <User className="h-4 w-4" /> Profile
          </button>
          <button type="button" onClick={() => { setOpen(false); onNavigate?.(); logout(); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-fg-3 hover:bg-bad-soft hover:text-bad">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function NavItem({ item, active, count, collapsed }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? (count > 0 ? `${item.label}, ${count} waiting` : item.label) : undefined}
      title={collapsed ? item.label : undefined}
      className={`relative flex items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors ${collapsed ? 'justify-center py-2' : 'py-1.5'} ${
        active ? 'bg-surface-2 font-medium text-fg' : 'text-fg-3 hover:bg-surface-2/60 hover:text-fg'
      } ${item.tourClass || ''}`}
    >
      {/* The same mark that means "today" marks where you are. */}
      {active && <span aria-hidden="true" className={`animate-pop-in absolute top-1.5 bottom-1.5 w-0.5 bg-accent-text ${collapsed ? '-left-2' : '-left-3'}`} />}
      <Icon className="h-[17px] w-[17px] shrink-0" />
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {count > 0 && (collapsed
        ? <span aria-hidden="true" className="absolute right-1.5 top-1 h-2 w-2 rounded-full bg-accent-text" />
        : <span className="rounded-md bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg">{count > 99 ? '99+' : count}</span>)}
    </Link>
  );
}

function SidebarBody({ onClose, isMobile, counts, onSearch, collapsed, onToggle }) {
  const { pathname } = useLocation();
  const { role, isSuperAdmin } = usePermissions();

  const item = (entry) => (
    <NavItem key={entry.path} item={entry} active={isActive(entry, pathname)} count={entry.badge ? counts[entry.badge] : 0} collapsed={collapsed} />
  );

  const { activeCompany } = useAuth();
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col ws-sidebar">
      <div className={`flex items-center gap-2 pt-3 ${collapsed ? 'flex-col px-2' : 'px-3'}`}>
        <Link to="/dashboard" className="flex items-center gap-2 px-1.5 text-fg" aria-label="WorkSphere home">
          <Mark className="w-7" />
          {!collapsed && <span className="text-sm font-semibold tracking-tight">WorkSphere</span>}
        </Link>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg ${collapsed ? '' : 'ml-auto'}`}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
        {isMobile && (
          <button type="button" onClick={onClose} className="ml-auto rounded-lg p-1.5 text-fg-3 hover:bg-surface-2" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex px-2 pt-3"><CompanySwitcher onNavigate={onClose} collapsed={collapsed} /></div>

      <button
        type="button"
        onClick={() => { onClose?.(); onSearch(); }}
        aria-label={collapsed ? 'Search' : undefined}
        title={collapsed ? 'Search (Ctrl K)' : undefined}
        className={`mt-2 flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-[13px] text-fg-3 transition-colors hover:border-line-strong hover:text-fg-2 ${collapsed ? 'mx-2 justify-center' : 'mx-3'}`}
      >
        <SearchIcon className="h-4 w-4" />
        {!collapsed && <>Search<kbd className="ml-auto text-[10px]">Ctrl K</kbd></>}
      </button>

      <nav aria-label="Main" className={`mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-2 ${collapsed ? 'px-2' : 'px-3'}`} data-lenis-prevent>
        {GROUPS.map((group) => {
          // Without a company only Home and Inbox lead anywhere.
          const items = group.items.filter((entry) => (activeCompany || entry.path === '/dashboard')
            && (!entry.roles || isSuperAdmin || entry.roles.includes(role)));
          if (!items.length) return null;
          return (
            <div key={group.title || 'top'} className="mb-2 space-y-px">
              {group.title && (collapsed
                ? <div className="mx-2 mb-2 border-t border-line" role="presentation" />
                : <p className="px-2.5 pb-1 pt-1 text-[11px] text-fg-3">{group.title}</p>)}
              {items.map(item)}
            </div>
          );
        })}
        <div className="mt-auto space-y-0.5">{FOOTER.filter((entry) => activeCompany || entry.section === 'inbox').map(item)}</div>
      </nav>

      <AccountMenu onNavigate={onClose} collapsed={collapsed} />
    </div>
  );
}

export default function Sidebar({ isMobileMenuOpen, onCloseMobileMenu, onSearch }) {
  const { pathname } = useLocation();
  const { activeCompany } = useAuth();
  const { canManage } = usePermissions();
  const [unread, setUnread] = useState(0);
  const [reviews, setReviews] = useState(0);
  const companyId = activeCompany?.id;
  // Desktop only; the phone drawer always shows names. Remembered on this browser.
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('ws_sidebar') === 'collapsed'; } catch { return false; }
  });
  const toggleCollapsed = () => setCollapsed((value) => {
    try { localStorage.setItem('ws_sidebar', value ? 'open' : 'collapsed'); } catch { /* private mode */ }
    return !value;
  });

  useEffect(() => { onCloseMobileMenu?.(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e) => { if (typeof e.detail?.unread === 'number') setUnread(e.detail.unread); };
    window.addEventListener('ws:notification-counts', handler);
    return () => window.removeEventListener('ws:notification-counts', handler);
  }, []);

  // How many tasks wait for this reviewer. Re-read when the screen changes.
  useEffect(() => {
    if (!companyId || !canManage) { setReviews(0); return undefined; }
    let cancelled = false;
    API.get(`/companies/${companyId}/tasks/verifications/pending`)
      .then((r) => { if (!cancelled) setReviews(r.data.verifications?.length || 0); })
      .catch(() => { if (!cancelled) setReviews(0); });
    return () => { cancelled = true; };
  }, [companyId, canManage, pathname]);

  const counts = { inbox: unread, reviews };

  return (
    <>
      <aside className={`z-30 hidden h-full shrink-0 border-r border-line transition-[width] duration-200 ease-ws lg:flex ${collapsed ? 'w-[68px]' : 'w-[232px]'}`}>
        <SidebarBody counts={counts} onSearch={onSearch} collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      <div
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity duration-300 lg:hidden ${isMobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onCloseMobileMenu}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] max-w-[88vw] border-r border-line shadow-pop duration-300 ease-ws lg:hidden ${isMobileMenuOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}
        style={{ transitionProperty: 'transform, visibility' }}
      >
        <SidebarBody isMobile onClose={onCloseMobileMenu} counts={counts} onSearch={onSearch} />
      </aside>
    </>
  );
}
