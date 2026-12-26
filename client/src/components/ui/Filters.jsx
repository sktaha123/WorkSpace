import { SettingsIcon } from '../Icons';
import Popover from './Popover';

/**
 * One button for how a list is narrowed or shown. `active` is what is chosen now, in words: it takes the place of
 * "Filter", so nobody wonders why the list is short. Children are `FilterField`s.
 */
export default function Filters({ active, onClear, iconOnly = false, children }) {
  return (
    <Popover
      label="Filter" width="w-72"
      button={(props) => (
        <button {...props} aria-label={active ? `Filter: ${active}` : 'Filter'} className={`ws-btn-secondary relative min-w-0 ${iconOnly ? 'shrink-0 !px-2.5' : ''} ${active ? '!border-fg' : ''}`}>
          <SettingsIcon className="h-[18px] w-[18px] shrink-0" />
          {!iconOnly && <span className="truncate">{active || 'Filter'}</span>}
          {iconOnly && active && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-fg ring-2 ring-canvas" aria-hidden="true" />}
        </button>
      )}
    >
      {(close) => (
        <div data-autofocus tabIndex={-1} className="space-y-5 outline-none lg:space-y-4 lg:p-4">
          {children}
          <div className="flex justify-end gap-2 pt-1">
            {active && onClear && <button type="button" onClick={onClear} className="ws-btn-secondary max-lg:flex-1">Clear</button>}
            <button type="button" onClick={close} className="ws-btn-primary max-lg:flex-1">Done</button>
          </div>
        </div>
      )}
    </Popover>
  );
}

/** One choice inside `Filters`: its name and a control. */
export function FilterField({ label, children }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-xs font-medium text-fg-2">{label}</p>
      {children}
    </div>
  );
}
