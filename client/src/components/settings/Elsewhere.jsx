import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useIsPhone } from '../../hooks/useIsPhone';
import usePlaces from '../../hooks/usePlaces';

/** What the company also decides once, but on the page it belongs to: leave days, holidays, pay, checklists. People look for it in Settings. */
export default function Elsewhere() {
  const isPhone = useIsPhone();
  const { elsewhere } = usePlaces();
  if (!elsewhere.length) return null;
  return (
    <nav aria-label="Set on other pages" className={isPhone ? 'ws-section overflow-hidden' : 'mt-5 border-t border-line pt-4'}>
      <p className={`text-xs text-fg-3 ${isPhone ? 'px-4 pb-1 pt-3.5 sm:px-5' : 'px-3 pb-1'}`}>On other pages</p>
      <ul className={isPhone ? 'divide-y divide-line' : 'space-y-px'}>
        {elsewhere.map((action) => (
          <li key={action.label}>
            <Link to={action.to} state={action.state} className={isPhone ? 'flex min-h-14 items-center gap-3 px-4 py-2.5 text-sm font-medium text-fg active:bg-surface-2 sm:px-5' : 'block rounded-xl px-3 py-2 text-sm text-fg-2 hover:text-fg'}>
              <span className="min-w-0 flex-1">{action.label}</span>
              {isPhone && <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
