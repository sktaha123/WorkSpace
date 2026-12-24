import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { titleFor } from '../../utils/pageTitle';
import Avatar from '../ui/Avatar';
import NotificationCenter from '../NotificationCenter';
import { SearchIcon } from '../Icons';

// Screens the tab bar opens directly. Everything else is one level down and gets a back button.
const ROOTS = ['/dashboard', '/tasks', '/okrs', '/projects', '/chat', '/menu'];

/**
 * Phone top bar. The page's own large title sits in the content; once that has scrolled away,
 * its name appears here. `scrollRef` is the element that scrolls.
 */
export default function PhoneTopBar({ scrollRef, onSearch }) {
  const { activeCompany } = useAuth();
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const isRoot = ROOTS.includes(pathname);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onScroll = () => setScrolled(el.scrollTop > 52);
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef, pathname]);

  // Opened from a link, there is nothing to go back to: go up a level instead.
  const back = () => {
    if (key !== 'default') navigate(-1);
    else navigate(ROOTS.find((root) => pathname.startsWith(`${root}/`)) || '/menu');
  };

  return (
    <header className={`relative z-20 flex shrink-0 items-center gap-1 border-b px-2 pt-[env(safe-area-inset-top)] transition-colors ${scrolled ? 'border-line bg-rail' : 'border-transparent'}`}>
      {isRoot ? (
        <Link to="/menu" className="flex h-12 w-12 items-center justify-center" aria-label={activeCompany ? `${activeCompany.name}, open menu` : 'Open menu'}>
          <Avatar name={activeCompany?.name || 'W'} src={activeCompany?.logo} size="sm" square />
        </Link>
      ) : (
        <button type="button" onClick={back} className="flex h-12 w-12 items-center justify-center text-fg active:opacity-50" aria-label="Back">
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      <p className={`min-w-0 flex-1 truncate text-center text-sm font-medium text-fg transition-opacity duration-200 ${scrolled ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
        {titleFor(pathname).split(' · ')[0]}
      </p>
      <button type="button" onClick={onSearch} className="flex h-12 w-10 items-center justify-center text-fg-2 active:opacity-50" aria-label="Search or jump to">
        <SearchIcon className="h-5 w-5" />
      </button>
      <NotificationCenter />
    </header>
  );
}
