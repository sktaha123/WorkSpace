import { Link, useLocation } from 'react-router-dom';
import { HomeIcon, TasksIcon, GoalsIcon, ProjectsIcon, BellIcon } from './Icons';
import { SECTIONS } from '../utils/sections';
import { useAuth } from '../context/AuthContext';

// Phone bar: the five main destinations. Team screens and Settings are in the menu (top left).
const ITEMS = [
  { path: '/dashboard', label: 'Home', icon: HomeIcon, exact: true },
  { path: '/tasks', label: 'My work', icon: TasksIcon },
  { path: '/okrs', label: 'Goals', icon: GoalsIcon },
  { path: '/projects', label: 'Projects', icon: ProjectsIcon },
  { path: '/notifications', label: 'Inbox', icon: BellIcon, section: 'inbox' },
];

export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const { activeCompany } = useAuth();
  const items = activeCompany ? ITEMS : ITEMS.filter((item) => item.path === '/dashboard' || item.section === 'inbox');

  return (
    <nav aria-label="Main, phone" className="grid shrink-0 grid-flow-col auto-cols-fr border-t border-line bg-surface px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden">
      {items.map((item) => {
        const paths = item.section ? SECTIONS[item.section].map((tab) => tab.path) : [item.path];
        const active = paths.some((path) => pathname === path || (!item.exact && pathname.startsWith(`${path}/`)));
        return (
          <Link
            key={item.path}
            to={item.path}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10.5px] ${active ? 'font-semibold text-fg' : 'text-fg-3'}`}
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
