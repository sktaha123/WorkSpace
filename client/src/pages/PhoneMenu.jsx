import { Link, Navigate } from 'react-router-dom';
import { BarChart3, Check, ChevronRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useIsPhone } from '../hooks/useIsPhone';
import { usePermissions } from '../hooks/usePermissions';
import Avatar from '../components/ui/Avatar';
import { EffectsSwitch, ThemeSwitch } from '../components/ui/AppearancePanel';
import { AttendanceIcon, BellIcon, ChatIcon, LeaveIcon, PeopleIcon, PlusIcon, ProjectsIcon, ReviewIcon, SettingsIcon } from '../components/Icons';

const roleLabel = (role) => String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase());

function Row({ to, icon: Icon, label, tone = 'text-fg' }) {
  return (
    <li>
      <Link to={to} className={`flex min-h-[52px] items-center gap-3.5 px-4 active:bg-surface-2 ${tone}`}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-fg-2">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="flex-1 text-sm">{label}</span>
        <ChevronRight className="h-4 w-4 text-fg-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

function Group({ title, children }) {
  return (
    <section className="px-4 sm:px-6">
      <h2 className="px-1 pb-1.5 text-xs font-medium text-fg-3">{title}</h2>
      <ul className="ws-group divide-y divide-line">{children}</ul>
    </section>
  );
}

/** Phones only: everything the tab bar has no room for. The desktop sidebar covers the same ground. */
export default function PhoneMenu() {
  const isPhone = useIsPhone();
  const { user, logout, activeCompany, companies, switchCompany, userRole } = useAuth();
  const { canManage, canReviewWork, isSuperAdmin } = usePermissions();
  if (!isPhone) return <Navigate to="/dashboard" replace />;

  const name = user?.name || user?.username || user?.email || 'Account';

  return (
    <div className="space-y-7 pb-8 pt-1">
      <h1 className="px-4 font-display font-medium text-4xl leading-[1.1] tracking-[-0.025em] text-fg sm:px-6">Menu</h1>

      <Link to="/profile" className="ws-group !mx-4 !mt-4 flex items-center gap-3.5 p-4 active:opacity-60 sm:!mx-6">
        <Avatar name={name} src={user?.avatar_url} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-medium text-fg">{name}</span>
          <span className="block truncate text-xs text-fg-3">{activeCompany ? `${roleLabel(userRole)} at ${activeCompany.name}` : 'View profile'}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-fg-3" aria-hidden="true" />
      </Link>

      {activeCompany && (
        <>
          <Group title="Work">
            {canReviewWork && <Row to="/verifications" icon={ReviewIcon} label="Reviews" />}
            <Row to="/projects" icon={ProjectsIcon} label="Projects" />
            {canManage && <Row to="/dashboard/reports" icon={BarChart3} label="Reports" />}
          </Group>
          <Group title="Team">
            <Row to="/chat" icon={ChatIcon} label="Chat" />
            <Row to="/members" icon={PeopleIcon} label="People" />
            <Row to="/attendance" icon={AttendanceIcon} label="Attendance" />
            <Row to="/leaves" icon={LeaveIcon} label="Leave" />
          </Group>
        </>
      )}

      <Group title="Workspace">
        {companies.length > 1 && companies.map(({ companies: company }) => company && (
          <li key={company.id}>
            <button type="button" onClick={() => switchCompany(company)} className="flex min-h-[52px] w-full items-center gap-4 px-4 text-left active:bg-surface-2">
              <Avatar name={company.name} src={company.logo} size="xs" square />
              <span className="flex-1 truncate text-sm text-fg">{company.name}</span>
              {activeCompany?.id === company.id && <Check className="h-5 w-5 text-accent-text" aria-label="Current" />}
            </button>
          </li>
        ))}
        <Row to="/notifications" icon={BellIcon} label="Inbox and invitations" />
        {activeCompany && <Row to="/company-profile" icon={SettingsIcon} label="Company settings" />}
        <Row to="/companies/new" icon={PlusIcon} label="Create a company" />
        {isSuperAdmin && <Row to="/superadmin" icon={ShieldAlert} label="Admin console" tone="text-warn" />}
      </Group>

      <Group title="Appearance">
        <li className="flex min-h-[52px] items-center justify-between gap-4 px-4 text-sm text-fg">Theme <ThemeSwitch /></li>
        <li className="flex min-h-[52px] items-center justify-between gap-4 px-4 text-sm text-fg">Background effects <EffectsSwitch /></li>
      </Group>

      <div className="px-4 sm:px-6">
        <button type="button" onClick={logout} className="ws-group block w-full px-4 py-3.5 text-center text-sm font-medium text-bad active:bg-surface-2">Sign out</button>
      </div>
    </div>
  );
}
