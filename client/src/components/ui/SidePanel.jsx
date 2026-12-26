import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Maximize2, X } from 'lucide-react';
import Modal from '../Modal';
import { useIsWide } from '../../hooks/useIsWide';

export const SIDE_HOST = 'side-panel'; // the place for it in layouts/MainLayout.jsx

/**
 * What was opened from a list. On a wide screen it stands beside the list, which stays usable: choosing another row
 * changes what is shown. Narrower screens and phones get the usual sheet. `to`: the same thing as a full page.
 */
export default function SidePanel({ title, onClose, to, footer, children }) {
  const wide = useIsWide();
  const titleId = useId();
  const panel = useRef(null);
  const [host, setHost] = useState(null);
  useLayoutEffect(() => { setHost(document.getElementById(SIDE_HOST)); }, []);

  // Focus goes in when it opens and back to the row when it closes.
  useEffect(() => {
    if (!wide || !host) return undefined;
    const before = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => { if (before && document.contains(before)) before.focus({ preventScroll: true }); };
  }, [wide, host]);

  useEffect(() => {
    if (!wide) return undefined;
    const onKey = (e) => {
      // Something on top (a dialog, a menu) or a field being typed in takes Escape first.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[aria-modal="true"], [role="menu"], [data-popover], [data-field-picker]')) return;
      if (e.target.closest?.('input, textarea, select')) { e.target.blur(); return; }
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [wide, onClose]);

  if (!wide) return <Modal isOpen onClose={onClose} title={title} variant="sheet" footer={footer}>{children}</Modal>;
  if (!host) return null;

  return createPortal(
    <section ref={panel} role="dialog" aria-labelledby={titleId} tabIndex={-1} className="animate-side-in flex h-full w-[400px] flex-col border-l border-line bg-surface outline-none min-[1400px]:w-[440px] 2xl:w-[520px]">
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line pl-5 pr-3">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-sm font-medium text-fg-2">{title}</h2>
        {to && <Link to={to} aria-label="Open as a full page" title="Open as a full page" className="rounded-lg p-2.5 text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg"><Maximize2 className="h-4 w-4" aria-hidden="true" /></Link>}
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className="rounded-lg p-2.5 text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5" data-lenis-prevent>{children}</div>
      {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </section>,
    host,
  );
}
