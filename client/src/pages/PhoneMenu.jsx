import { Link, Navigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/liveStore';
import { useIsPhone } from '../hooks/useIsPhone';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import usePhoneTabs from '../hooks/usePhoneTabs';
import AlertsRow from '../components/phone/AlertsRow';
import SoundRow from '../components/phone/SoundRow';
import Avatar from '../components/ui/Avatar';
import { EffectsSwitch, ThemeSwitch } from '../components/ui/AppearancePanel';
import { AttendanceIcon, CalendarIcon, ChatIcon, CustomersIcon, GoalsIcon, LeaveIcon, PayIcon, CountIcon, PeopleIcon, ProjectsIcon, ReportsIcon, ReviewIcon, TasksIcon } from '../components/Icons';

const roleLabel = (role) => String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase());

const Count = ({ n, className = '' }) => (n > 0 ? <span className={`tabular-nums text-xs text-accent-text ${className}`}>{n > 99 ? '99+' : n}</span> : null);

/** A place to go: its icon, with the name small under it. */
function Place({ to, icon: Icon, label, count = 0 }) {
  return (
    <li>
      <Link to={to} aria-label={count > 0 ? `${label}, ${count} waiting` : undefined} className="flex flex-col items-center gap-2 py-3 text-fg active:opacity-60">
        <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-2">
          <Icon className="h-7 w-7" />
          {count > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-accent px-1.5 text-center text-2xs font-medium leading-5 tabular-nums text-accent-fg">{count > 99 ? '99+' : count}</span>}
        </span>
        <span className="text-2xs font-medium text-fg-2">{label}</span>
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
  const { may, pays, counts, canReviewWork, isSuperAdmin } = usePermissions();
  const { reviews, inbox, chat } = useCounts();
  const { tabs } = usePhoneTabs();
  const has = useFeatures();
  const hasTab = (path) => tabs.some((tab) => tab.path === path);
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
        <ul aria-label="Go to" className="ws-section grid grid-cols-4 px-2 py-2.5">
          {canReviewWork && <Place to="/verifications" icon={ReviewIcon} label="Reviews" count={reviews} />}
          {!hasTab('/tasks') && <Place to="/tasks" icon={TasksIcon} label="My work" />}
          {!hasTab('/chat') && <Place to="/chat" icon={ChatIcon} label="Chat" count={chat} />}
          <Place to="/calendar" icon={CalendarIcon} label="Calendar" />
          {may('CUSTOMERS_SEE') && <Place to="/customers" icon={CustomersIcon} label="Customers" />}
          {has('PROJECTS') && <Place to="/projects" icon={ProjectsIcon} label="Projects" />}
          {has('GOALS') && !hasTab('/okrs') && <Place to="/okrs" icon={GoalsIcon} label="Goals" />}
          <Place to="/members" icon={PeopleIcon} label="People" />
          <Place to="/attendance" icon={AttendanceIcon} label="Attendance" />
          <Place to="/leaves" icon={LeaveIcon} label="Leave" />
          {counts && <Place to="/counts" icon={CountIcon} label="Daily count" />}
          {pays && <Place to="/pay" icon={PayIcon} label="Pay" />}
          {may('REPORTS_SEE') && (has('REPORTS') ? <Place to="/dashboard/reports" icon={ReportsIcon} label="Reports" /> : <Place to="/dashboard/day" icon={ReportsIcon} label="Today" />)}
        </ul>
      )}

      <ul className="ws-section divide-y divide-line">
        <Item to="/notifications" label="Inbox and invitations" count={inbox} />
        {activeCompany && (may('COMPANY_PROFILE') || may('COMPANY_FILES')) && <Item to="/company-profile" label="Company settings" />}
        {activeCompany && may('WORK_SETUP') && <Item to="/work-setup" label="Work and prices" />}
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
