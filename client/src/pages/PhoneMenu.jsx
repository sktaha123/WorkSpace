import { Link, Navigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/liveStore';
import { useIsPhone } from '../hooks/useIsPhone';
import { usePermissions } from '../hooks/usePermissions';
import usePlaces from '../hooks/usePlaces';
import usePhoneTabs from '../hooks/usePhoneTabs';
import AlertsRow from '../components/phone/AlertsRow';
import SoundRow from '../components/phone/SoundRow';
import Avatar from '../components/ui/Avatar';
import { EffectsSwitch, ThemeSwitch } from '../components/ui/AppearancePanel';
import { SearchIcon } from '../components/Icons';

const roleLabel = (role) => String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase());

const Count = ({ n, className = '' }) => (n > 0 ? <span className={`tabular-nums text-xs text-accent-text ${className}`}>{n > 99 ? '99+' : n}</span> : null);

/** A place to go: its icon, its name, and what it is for. */
function Place({ place: { path, icon: Icon, label, text }, count = 0 }) {
  return (
    <li>
      <Link to={path} aria-label={count > 0 ? `${label}, ${count} waiting` : undefined} className="flex min-h-[64px] items-center gap-3.5 px-4 py-2.5 active:bg-surface-2 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-fg"><Icon className="h-[22px] w-[22px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{label}</span>
          <span className="block text-xs text-fg-3">{text}</span>
        </span>
        {count > 0 && <span className="min-w-5 shrink-0 rounded-full bg-accent px-1.5 text-center text-2xs font-medium leading-5 tabular-nums text-accent-fg">{count > 99 ? '99+' : count}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Something to open now and then. */
const Item = ({ to, label, count = 0, tone = 'text-fg' }) => (
  <li>
    <Link to={to} className={`flex min-h-14 items-center gap-3 px-4 text-sm font-medium sm:px-5 ${tone}`}><span className="flex-1">{label}</span><Count n={count} /><ChevronRight className="h-4 w-4 text-fg-3" aria-hidden="true" /></Link>
  </li>
);

/** Phones only: everything the tab bar has no room for. The desktop sidebar covers the same ground. */
export default function PhoneMenu() {
  const isPhone = useIsPhone();
  const { user, logout, activeCompany, userRole } = useAuth();
  const { isSuperAdmin } = usePermissions();
  const counts = useCounts();
  const { tabs } = usePhoneTabs();
  const { groups, settings } = usePlaces();
  // What has a tab of its own is not repeated here.
  const shown = groups.map((group) => ({ ...group, places: group.places.filter((place) => !tabs.some((tab) => tab.path === place.path)) })).filter((group) => group.places.length);
  if (!isPhone) return <Navigate to="/dashboard" replace />;

  const name = user?.name || user?.username || user?.email || 'Account';

  return (
    <div className="space-y-3 px-4 pb-8 pt-1 sm:px-6">
      <h1 className="sr-only">Menu</h1>

      <Link to="/profile" className="ws-section flex items-center gap-3.5 p-4 active:bg-surface-2">
        <Avatar name={name} src={user?.avatar_url} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{name}</span>
          <span className="block truncate text-xs text-fg-3">{activeCompany ? roleLabel(userRole) : 'View profile'}</span>
        </span>
      </Link>

      {activeCompany && (
        <Link to="/guide" className="ws-section flex min-h-14 items-center gap-3 px-4 active:bg-surface-2 sm:px-5">
          <SearchIcon className="h-5 w-5 shrink-0 text-fg-3" />
          <span className="flex-1 text-sm font-medium text-fg">What do you want to do?</span>
          <ChevronRight className="h-4 w-4 text-fg-3" aria-hidden="true" />
        </Link>
      )}

      {shown.map((group) => (
        <section key={group.title} aria-label={group.title} className="ws-section overflow-hidden">
          <h2 className="px-4 pb-1 pt-3.5 text-xs text-fg-3 sm:px-5">{group.title}</h2>
          <ul>{group.places.map((place) => <Place key={place.id} place={place} count={place.badge ? counts[place.badge] : 0} />)}</ul>
        </section>
      ))}

      <ul className="ws-section divide-y divide-line">
        {settings && <Item to={settings.path} label="Company settings" />}
        <Item to="/notifications" label="Inbox and invitations" count={counts.inbox} />
        <Item to="/companies/new" label="Create a company" />
        {isSuperAdmin && <Item to="/superadmin" label="Admin console" tone="text-warn" />}
      </ul>

      <ul aria-label="This phone" className="ws-section divide-y divide-line">
        <AlertsRow />
        <SoundRow />
        <li className="flex min-h-[60px] items-center justify-between gap-4 px-4 text-sm font-medium text-fg sm:px-5">Theme <ThemeSwitch /></li>
        <li className="flex min-h-[60px] items-center justify-between gap-4 px-4 text-sm font-medium text-fg sm:px-5">See-through bars <EffectsSwitch /></li>
        <li><button type="button" onClick={() => logout()} className="block min-h-14 w-full px-4 text-left text-sm font-medium text-bad sm:px-5">Sign out</button></li>
      </ul>
    </div>
  );
}
