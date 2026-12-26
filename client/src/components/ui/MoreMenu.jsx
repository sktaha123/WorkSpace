import { MoreHorizontal } from 'lucide-react';
import { useIsPhone } from '../../hooks/useIsPhone';
import Popover from './Popover';

/**
 * The "⋯" of a page or a row: everything that is not done every day, so the one thing that is stands alone.
 * items: [{ label, icon, onClick, danger }]. Empty places in the list are skipped, and without items there is no button.
 */
export default function MoreMenu({ label = 'More', items, quiet = false }) {
  const isPhone = useIsPhone();
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <Popover
      label={label} menu
      button={(props) => (
        <button {...props} aria-label={label} title="More" className={quiet ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg lg:h-9 lg:w-9' : 'ws-btn-secondary shrink-0 !px-2.5 max-lg:-mr-2.5 max-lg:!border-transparent max-lg:!bg-transparent'}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    >
      {(close) => (
        <div className={isPhone ? '-mx-5 -mt-3 divide-y divide-line' : 'p-1.5'}>
          {shown.map(({ label: name, icon: Icon, onClick, danger }) => (
            <button
              key={name} type="button" role={isPhone ? undefined : 'menuitem'}
              onClick={() => { close(); onClick(); }}
              className={`flex w-full items-center gap-3 text-left text-sm outline-none active:bg-surface-2 lg:hover:bg-surface-2 lg:focus-visible:bg-surface-2 ${isPhone ? 'min-h-14 px-5' : 'rounded-lg px-2.5 py-2'} ${danger ? 'text-bad' : 'text-fg'}`}
            >
              {Icon && <Icon className={isPhone ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'} aria-hidden="true" />}{name}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
