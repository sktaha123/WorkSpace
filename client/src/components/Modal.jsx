import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Reusable Modal component.
 * Props:
 *  - isOpen: boolean
 *  - onClose: () => void
 *  - title: string
 *  - children: ReactNode
 *  - maxWidth: Tailwind max-w class string (default 'max-w-md')
 *  - footer: ReactNode, optional footer with action buttons
 *  - variant: 'dialog' (centred, default) or 'sheet' (full-height panel from the right, for create forms). On phones both rise from the bottom.
 *
 * Keyboard and screen reader behaviour: Escape closes, Tab stays inside the dialog, focus moves in when it
 * opens (to the element marked data-autofocus, else the first control) and returns to where it was when it
 * closes, and the dialog is named by its title.
 */
export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md', footer, variant = 'dialog' }) {
  const titleId = useId();
  const dialogRef = useRef(null);

  // Prevent body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  // Focus in on open, back out on close
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.activeElement;
    const root = dialogRef.current;
    const target = root?.querySelector('[data-autofocus]') || root?.querySelector(FOCUSABLE);
    // Skip the header close button when there is something better to focus
    const preferred = root?.querySelector('[data-autofocus]')
      || [...(root?.querySelectorAll(FOCUSABLE) || [])].find((el) => !el.hasAttribute('data-modal-close'))
      || target;
    preferred?.focus();
    return () => { if (previous && document.contains(previous)) previous.focus(); };
  }, [isOpen]);

  // Keyboard: Escape closes, Tab wraps inside the dialog
  useEffect(() => {
    if (!isOpen) return undefined;
    const handler = (e) => {
      // With one dialog open on top of another (a confirmation inside a form), only the one holding focus reacts.
      const active = document.activeElement;
      if (active && active !== document.body && !dialogRef.current?.contains(active)) return;
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const items = [...(dialogRef.current?.querySelectorAll(FOCUSABLE) || [])].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sheet = variant === 'sheet';

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex bg-black/50 animate-fade-in ${sheet ? 'items-end lg:justify-end' : 'items-end justify-center sm:items-center sm:p-4'}`}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`ws-panel flex w-full flex-col overflow-hidden p-0 shadow-pop max-sm:!max-w-none max-sm:!rounded-b-none max-sm:!rounded-t-[20px] max-sm:!border-x-0 max-sm:!border-b-0 max-sm:animate-sheet-up ${sheet ? 'max-h-[94dvh] sm:h-full sm:max-h-none sm:max-w-lg sm:!rounded-none sm:animate-sheet-in sm:ml-auto' : `${maxWidth} max-h-[90dvh] sm:animate-pop-in`}`}
      >
        {/* Phones: the handle that says this slides over the page */}
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between px-5 py-3 sm:border-b sm:border-line sm:py-3.5">
          <h2 id={titleId} className="text-base font-semibold text-fg">{title}</h2>
          <button
            type="button"
            data-modal-close
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-2 text-fg-3 hover:text-fg transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className={`flex-1 overflow-y-auto overscroll-contain px-5 pt-4 ${footer ? 'pb-4' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}`} data-lenis-prevent>
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="flex items-center justify-end gap-2 shrink-0 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:*:flex-1">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
