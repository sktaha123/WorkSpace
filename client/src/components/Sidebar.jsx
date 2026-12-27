import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgeCheck, Check, ChevronsUpDown, LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/liveStore';
import usePlaces, { isAt } from '../hooks/usePlaces';
import useSwitchCompany from '../hooks/useSwitchCompany';
import { needsCompany } from '../utils/sections';
import Avatar from './ui/Avatar';
import AppearancePanel from './ui/AppearancePanel';
import { BellIcon, HelpIcon, PlusIcon, SearchIcon, ShieldIcon } from './Icons';

// The places themselves are in utils/places.js. These two help to get around.
const GUIDE = { id: 'guide', label: 'What you can do', path: '/guide', icon: HelpIcon };
const INBOX = { id: 'inbox', label: 'Inbox', path: '/notifications', paths: ['/invites'], icon: BellIcon, badge: 'inbox' };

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

function CompanySwitcher() {
  const { activeCompany, companies, userRole } = useAuth();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { ref, open, setOpen } = useDismiss();
  const create = () => { setOpen(false); navigate('/companies/new'); };

  if (!activeCompany) {
    // Those pages ask for the company's name themselves (components/CompanyGate.jsx).
    if (needsCompany(pathname) || pathname === '/companies/new') return null;
    return (
      <button type="button" onClick={create} className="ws-btn-primary w-full">
        <PlusIcon className="h-4 w-4" /> Create a company
      </button>
    );
  }

  return (
    <div className="relative min-w-0 flex-1" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="tour-company flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface">
        <Avatar name={activeCompany.name} src={activeCompany.logo} size="md" square />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-sm font-semibold text-fg">
            <span className="truncate">{activeCompany.name}</span>
            {activeCompany.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-ok" aria-label="Verified company" />}
          </span>
          <span className="block text-2xs text-fg-3">{roleLabel(userRole)}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-fg-3" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-2xl bg-surface p-1.5 shadow-pop animate-slide-down">
          <p className="px-2 py-1.5 text-2xs text-fg-3">Your companies</p>
          <div className="max-h-64 overflow-y-auto" data-lenis-prevent>
            {companies.map(({ companies: company, role }) => company && (
              <button
                key={company.id}
                type="button"
                onClick={() => { switchCompany(company); setOpen(false); }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2"
              >
                <Avatar name={company.name} src={company.logo} size="sm" square />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">{company.name}</span>
                  <span className="block text-2xs text-fg-3">{roleLabel(role)}</span>
                </span>
                {activeCompany.id === company.id && <Check className="h-4 w-4 shrink-0 text-fg" aria-label="Current" />}
              </button>
            ))}
          </div>
          <button type="button" onClick={create} className="mt-1 flex w-full items-center gap-2 border-t border-line px-2 py-2 text-sm text-fg-2 hover:text-fg">
            <PlusIcon className="h-4 w-4" /> Create a company
          </button>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { user, logout, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const { ref, open, setOpen } = useDismiss();
  const name = user?.name || user?.username || user?.email || 'Account';
  const go = (path) => { setOpen(false); navigate(path); };

  return (
    <div className="relative p-2" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface">
        <Avatar name={name} src={user?.avatar_url} size="sm" />
        <span className="min-w-0 flex-1 truncate text-sm text-fg-2">{name}</span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-fg-3" />
      </button>
      {open && (
        <div className="absolute bottom-full left-2 right-2 z-50 mb-1 rounded-2xl bg-surface p-1.5 shadow-pop animate-slide-down">
          <p className="truncate px-2.5 py-1.5 text-2xs text-fg-3">{user?.email}</p>
          <div className="border-y border-line"><AppearancePanel /></div>
          {isSuperAdmin && (
            <button type="button" onClick={() => go('/superadmin')} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-warn hover:bg-warn-soft">
              <ShieldIcon className="h-4 w-4" /> Admin console
            </button>
          )}
          <button type="button" onClick={() => go('/profile')} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-fg-2 hover:bg-surface-2">
            <User className="h-4 w-4" /> Profile
          </button>
          <button type="button" onClick={() => { setOpen(false); logout(); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-fg-3 hover:bg-bad-soft hover:text-bad">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function NavItem({ item, active, count }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.path}
      title={item.text}
      aria-current={active ? 'page' : undefined}
      className={`relative flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm transition-colors ${
        active ? 'bg-surface font-medium text-fg [--ws-ic-thread:var(--ws-accent-text)]' : 'text-fg-2 hover:bg-surface/60 hover:text-fg'
      } tour-${item.id}`}
    >
      <Icon className="h-[19px] w-[19px] shrink-0" />
      <span className="flex-1 truncate">{item.label}</span>
      {count > 0 && <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-2xs font-medium leading-5 tabular-nums text-accent-fg">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}

function SidebarBody({ counts, onSearch }) {
  const { pathname } = useLocation();
  const { home, groups, settings } = usePlaces();
  const item = (place) => <NavItem key={place.id} item={place} active={isAt(place, pathname)} count={place.badge ? counts[place.badge] : 0} />;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <div className="flex px-2 pt-3"><CompanySwitcher /></div>

      <button
        type="button"
        onClick={onSearch}
        className="mx-3 mt-2 flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2 text-sm text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg-2"
      >
        <SearchIcon className="h-4 w-4" />
        Search
        <kbd className="ml-auto text-2xs">Ctrl K</kbd>
      </button>

      <nav aria-label="Main" className="mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-2" data-lenis-prevent>
        {item(home)}
        {groups.map((group) => (
          <div key={group.title} className="mt-1.5 space-y-px">
            <p className="px-3 pb-1 pt-2 text-2xs text-fg-3">{group.title}</p>
            {group.places.map(item)}
          </div>
        ))}
      </nav>
      {/* Always in sight, however long the list above is. */}
      <nav aria-label="Help and settings" className="space-y-px px-3 py-2">{[GUIDE, INBOX, settings].filter(Boolean).map(item)}</nav>

      <AccountMenu />
    </div>
  );
}

export default function Sidebar({ onSearch }) {
  const counts = useCounts();

  return (
    <aside aria-label="Sidebar" className="z-30 flex h-full w-[232px] shrink-0">
      <SidebarBody counts={counts} onSearch={onSearch} />
    </aside>
  );
}
