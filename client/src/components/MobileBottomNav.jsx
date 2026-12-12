import { Link, useLocation } from 'react-router-dom';
import { HomeIcon, TasksIcon, GoalsIcon, ProjectsIcon, ReviewIcon } from './Icons';
import { SECTIONS } from '../utils/sections';

// Phone bar: the five main destinations. Team screens and Settings are in the menu (top left).
const ITEMS = [
  { path: '/dashboard', label: 'Home', icon: HomeIcon, section: 'home' },
  { path: '/tasks', label: 'My work', icon: TasksIcon },
  { path: '/okrs', label: 'Goals', icon: GoalsIcon },
  { path: '/projects', label: 'Projects', icon: ProjectsIcon },
  { path: '/notifications', label: 'Inbox', icon: ReviewIcon, section: 'inbox' },
];

export default function MobileBottomNav() {
  const { pathname } = useLocation();

  return (
    <nav aria-label="Main, phone" className="grid shrink-0 grid-cols-5 border-t border-slate-200 bg-white px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden">
      {ITEMS.map((item) => {
        const paths = item.section ? SECTIONS[item.section].map((tab) => tab.path) : [item.path];
        const active = paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
        return (
          <Link
            key={item.path}
            to={item.path}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10.5px] ${active ? 'font-semibold text-slate-950' : 'text-slate-500'}`}
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
