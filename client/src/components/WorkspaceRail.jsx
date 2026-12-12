import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgeCheck, LogOut, Moon, ShieldAlert, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setAppearance, useAppearance } from '../utils/theme';
import { Mark } from './Brand';
import { PlusIcon } from './Icons';
import Avatar from './ui/Avatar';
import AppearancePanel from './ui/AppearancePanel';

const tile = 'relative flex h-11 w-11 items-center justify-center rounded-2xl transition-[transform,border-radius,background-color] duration-200 ease-spring hover:rounded-xl active:scale-95';

/** The far-left strip: one tile per company, then appearance and account. */
export default function WorkspaceRail({ onNavigate }) {
  const { activeCompany, companies, switchCompany, user, logout, isSuperAdmin } = useAuth();
  const { theme } = useAppearance();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const name = user?.name || user?.username || user?.email || 'Account';

  useEffect(() => {
    const close = (e) => { if (!menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (path) => { setOpen(false); navigate(path); onNavigate?.(); };

  return (
    <div className="flex h-full w-[68px] shrink-0 flex-col items-center gap-2 border-r border-line bg-rail py-3">
      <Link to="/dashboard" aria-label="Home" className="mb-1 flex h-11 w-11 items-center justify-center text-fg">
        <Mark className="w-8" />
      </Link>
      <span className="h-px w-8 bg-line" />

      <div className="tour-company flex min-h-0 w-full flex-col items-center gap-2 overflow-y-auto py-1" data-lenis-prevent>
        {companies.map(({ companies: company, role }) => {
          if (!company) return null;
          const active = activeCompany?.id === company.id;
          return (
            <div key={company.id} className="group relative flex w-full justify-center">
              <span className={`absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-fg transition-all duration-300 ease-spring ${active ? 'h-7' : 'h-0 group-hover:h-3'}`} />
              <button
                type="button"
                onClick={() => { switchCompany(company); onNavigate?.(); }}
                aria-pressed={active}
                aria-label={`${company.name} (${String(role).toLowerCase()})`}
                title={company.name}
                className={`${tile} ${active ? '!rounded-xl' : 'opacity-60 hover:opacity-100'}`}
              >
                <Avatar name={company.name} src={company.logo} size="lg" square className="!h-11 !w-11 !rounded-[inherit]" />
                {company.is_verified && <BadgeCheck className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-rail text-ok" />}
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => go('/companies/new')} aria-label="Create a company" title="Create a company" className={`${tile} border border-dashed border-line-strong text-fg-3 hover:border-accent hover:bg-accent-soft hover:text-accent-text`}>
          <PlusIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1" />

      <button
        type="button"
        onClick={() => setAppearance({ theme: theme === 'dark' ? 'light' : 'dark' })}
        aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
        title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        className="flex h-10 w-10 items-center justify-center rounded-xl text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <span key={theme} className="animate-pop-in">{theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}</span>
      </button>

      <div className="relative" ref={menu}>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Account and appearance" className="rounded-full transition-transform duration-200 ease-spring hover:scale-105 active:scale-95">
          <Avatar name={name} src={user?.avatar_url} />
        </button>
        {open && (
          <div className="fixed bottom-3 left-[76px] z-[60] w-60 rounded-2xl border border-line-strong bg-surface p-1.5 shadow-pop animate-slide-down">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-semibold text-fg">{name}</p>
              <p className="truncate text-xs text-fg-3">{user?.email}</p>
            </div>
            <div className="border-y border-line py-1">
              <AppearancePanel />
            </div>
            {isSuperAdmin && (
              <button type="button" onClick={() => go('/superadmin')} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-warn hover:bg-warn-soft">
                <ShieldAlert className="h-4 w-4" /> Admin console
              </button>
            )}
            <button type="button" onClick={() => go('/profile')} className={`mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] hover:bg-surface-2 ${pathname === '/profile' ? 'text-fg' : 'text-fg-2'}`}>
              <User className="h-4 w-4" /> Profile
            </button>
            <button type="button" onClick={() => { setOpen(false); onNavigate?.(); logout(); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-fg-3 hover:bg-bad-soft hover:text-bad">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
