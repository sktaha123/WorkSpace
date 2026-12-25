import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/liveStore';
import { useIsPhone } from '../hooks/useIsPhone';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import usePhoneTabs from '../hooks/usePhoneTabs';
import AlertsRow from '../components/phone/AlertsRow';
import SoundRow from '../components/phone/SoundRow';
import LanguageRow from '../components/phone/LanguageRow';
import Avatar from '../components/ui/Avatar';
import { EffectsSwitch, ThemeSwitch } from '../components/ui/AppearancePanel';
import { AttendanceIcon, CalendarIcon, ChatIcon, GoalsIcon, LeaveIcon, PeopleIcon, ProjectsIcon, ReportsIcon, ReviewIcon, TasksIcon } from '../components/Icons';
import { tr } from '../utils/language';

const roleLabel = (role) => tr(String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase()));

const Count = ({ n, className = '' }) => (n > 0 ? <span className={`font-mono text-xs text-accent-text ${className}`}>{n > 99 ? '99+' : n}</span> : null);

/** A place to go: its icon, with the name small under it. */
function Place({ to, icon: Icon, label, count = 0 }) {
  return (
    <li>
      <Link to={to} aria-label={count > 0 ? `${label}, ${count} waiting` : undefined} className="flex flex-col items-center gap-2.5 rounded-xl py-3.5 text-fg active:opacity-60">
        <span className="relative">
          <Icon className="h-7 w-7" />
          <Count n={count} className="absolute -top-1.5 left-full" />
        </span>
        <span className="text-2xs text-fg-3">{label}</span>
      </Link>
    </li>
  );
}

/** Something to open now and then: words only. */
const Item = ({ to, label, count = 0, tone = 'text-fg' }) => (
  <li>
    <Link to={to} className={`flex min-h-12 items-center justify-between gap-4 px-4 text-sm sm:px-6 ${tone}`}>{label}<Count n={count} /></Link>
  </li>
);

/** Phones only: everything the tab bar has no room for. The desktop sidebar covers the same ground. */
export default function PhoneMenu() {
  const isPhone = useIsPhone();
  const { user, logout, activeCompany, userRole } = useAuth();
  const { canManage, canReviewWork, isSuperAdmin } = usePermissions();
  const { reviews, inbox, chat } = useCounts();
  const { tabs } = usePhoneTabs();
  const has = useFeatures();
  const hasTab = (path) => tabs.some((tab) => tab.path === path);
  if (!isPhone) return <Navigate to="/dashboard" replace />;

  const name = user?.name || user?.username || user?.email || 'Account';

  return (
    <div className="space-y-6 pb-8 pt-1">
      <h1 className="sr-only">{tr('Menu')}</h1>

      <Link to="/profile" className="flex items-center gap-3.5 px-4 py-2 active:opacity-60 sm:px-6">
        <Avatar name={name} src={user?.avatar_url} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-2xl font-medium leading-tight text-fg">{name}</span>
          <span className="block truncate text-xs text-fg-3">{activeCompany ? roleLabel(userRole) : tr('View profile')}</span>
        </span>
      </Link>

      {activeCompany && (
        <ul aria-label="Go to" className="grid grid-cols-4 gap-y-2 border-y border-line px-2 py-3">
          {canReviewWork && <Place to="/verifications" icon={ReviewIcon} label={tr('Reviews')} count={reviews} />}
          {!hasTab('/tasks') && <Place to="/tasks" icon={TasksIcon} label={tr('My work')} />}
          {!hasTab('/chat') && <Place to="/chat" icon={ChatIcon} label={tr('Chat')} count={chat} />}
          <Place to="/calendar" icon={CalendarIcon} label={tr('Calendar')} />
          {has('PROJECTS') && <Place to="/projects" icon={ProjectsIcon} label={tr('Projects')} />}
          {has('GOALS') && !hasTab('/okrs') && <Place to="/okrs" icon={GoalsIcon} label={tr('Goals')} />}
          <Place to="/members" icon={PeopleIcon} label={tr('People')} />
          <Place to="/attendance" icon={AttendanceIcon} label={tr('Attendance')} />
          <Place to="/leaves" icon={LeaveIcon} label={tr('Leave')} />
          {canManage && (has('REPORTS') ? <Place to="/dashboard/reports" icon={ReportsIcon} label={tr('Reports')} /> : <Place to="/dashboard/day" icon={ReportsIcon} label={tr('Today')} />)}
        </ul>
      )}

      <ul>
        <Item to="/notifications" label={tr('Inbox and invitations')} count={inbox} />
        {activeCompany && <Item to="/company-profile" label={tr('Company settings')} />}
        <Item to="/companies/new" label={tr('Create a company')} />
        {isSuperAdmin && <Item to="/superadmin" label="Admin console" tone="text-warn" />}
      </ul>

      <ul aria-label="This phone" className="border-t border-line pt-3">
        <LanguageRow />
        <AlertsRow />
        <SoundRow />
        <li className="flex min-h-[52px] items-center justify-between gap-4 px-4 text-sm text-fg sm:px-6">{tr('Theme')} <ThemeSwitch /></li>
        <li className="flex min-h-[52px] items-center justify-between gap-4 px-4 text-sm text-fg sm:px-6">{tr('Background effects')} <EffectsSwitch /></li>
        <li><button type="button" onClick={logout} className="block min-h-12 w-full px-4 text-left text-sm text-bad sm:px-6">{tr('Sign out')}</button></li>
      </ul>
    </div>
  );
}
