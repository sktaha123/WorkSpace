import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BadgeCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SECTIONS } from '../utils/sections';
import WorkspaceRail from './WorkspaceRail';
import {
  HomeIcon, GoalsIcon, ProjectsIcon, TasksIcon, ReviewIcon,
  AttendanceIcon, ChatIcon, PeopleIcon, SettingsIcon, SearchIcon,
} from './Icons';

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

function NavItem({ item, active, count }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      data-active={active ? 'true' : undefined}
      className={`relative z-10 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors duration-150 ${
        active ? 'font-semibold text-fg' : 'font-medium text-fg-3 hover:bg-surface-2/60 hover:text-fg'
      } ${item.tourClass || ''}`}
    >
      <Icon className={`h-[19px] w-[19px] shrink-0 transition-colors ${active ? 'text-accent-text' : ''}`} />
      <span className="flex-1 truncate">{item.label}</span>
      {count > 0 && (
        <span className="animate-pop-in rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-[18px] text-white">{count > 99 ? '99+' : count}</span>
      )}
    </Link>
  );
}

function SidebarBody({ onClose, isMobile, counts, onSearch }) {
  const { pathname } = useLocation();
  const { activeCompany, userRole } = useAuth();
  const navRef = useRef(null);
  const [marker, setMarker] = useState(null);

  // The highlight behind the current item slides to it.
  useLayoutEffect(() => {
    const current = navRef.current?.querySelector('[data-active]');
    setMarker(current ? { top: current.offsetTop, height: current.offsetHeight } : null);
  }, [pathname]);

  const item = (entry) => (
    <NavItem key={entry.path} item={entry} active={isActivePath(entry, pathname)} count={entry.badge ? counts[entry.badge] : 0} />
  );

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-surface">
      <div className="flex items-start gap-2 px-4 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[15px] font-semibold text-fg">
            <span className="truncate">{activeCompany?.name || 'WorkSphere'}</span>
            {activeCompany?.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-ok" aria-label="Verified company" />}
          </p>
          <p className="text-xs text-fg-3">{activeCompany ? String(userRole || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : 'No company yet'}</p>
        </div>
        {isMobile && (
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-fg-3 hover:bg-surface-2" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => { onClose?.(); onSearch(); }}
        className="mx-3 mb-2 flex items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-fg-3 transition-colors hover:border-line-strong hover:text-fg-2"
      >
        <SearchIcon className="h-4 w-4" />
        Search
        <kbd className="ml-auto rounded-md border border-line-strong px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
      </button>

      <nav ref={navRef} aria-label="Main" className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-1" data-lenis-prevent>
        {marker && (
          <span
            aria-hidden="true"
            className="absolute left-3 right-3 top-0 rounded-xl border border-line bg-surface-2 transition-[transform,height] duration-300 ease-spring"
            style={{ transform: `translateY(${marker.top}px)`, height: marker.height }}
          />
        )}
        {MAIN_NAV.map(item)}
        <p className="px-3 pb-1 pt-5 text-[11px] font-medium text-fg-3">Team</p>
        {TEAM_NAV.map(item)}
        <div className="flex-1" />
        {item(SETTINGS_NAV)}
      </nav>
      <div className="h-3 shrink-0" />
    </div>
  );
}

export default function Sidebar({ isMobileMenuOpen, onCloseMobileMenu, onSearch }) {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState({ notifications: 0, verify: 0 });

  useEffect(() => { onCloseMobileMenu?.(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e) => setCounts((prev) => ({
      notifications: typeof e.detail?.unread === 'number' ? e.detail.unread : prev.notifications,
      verify: typeof e.detail?.verifyPending === 'number' ? e.detail.verifyPending : prev.verify,
    }));
    window.addEventListener('ws:notification-counts', handler);
    return () => window.removeEventListener('ws:notification-counts', handler);
  }, []);

  return (
    <>
      <aside className="z-30 hidden h-full shrink-0 lg:flex">
        <WorkspaceRail />
        <div className="flex w-[232px] border-r border-line">
          <SidebarBody counts={counts} onSearch={onSearch} />
        </div>
      </aside>

      <div
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity duration-300 lg:hidden ${isMobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onCloseMobileMenu}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[320px] max-w-[88vw] border-r border-line shadow-pop transition-transform duration-300 ease-ws lg:hidden ${isMobileMenuOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}
        style={{ transitionProperty: 'transform, visibility' }}
      >
        <WorkspaceRail onNavigate={onCloseMobileMenu} />
        <SidebarBody isMobile onClose={onCloseMobileMenu} counts={counts} onSearch={onSearch} />
      </aside>
    </>
  );
}
