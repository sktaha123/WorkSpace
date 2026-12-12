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
 *  - variant: 'dialog' (centred, default) or 'sheet' (full-height panel from the right, for create forms)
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
      className={`fixed inset-0 z-50 flex bg-slate-900/50 animate-fade-in ${sheet ? 'justify-end' : 'items-center justify-center p-4'}`}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`ws-card w-full p-0 shadow-2xl flex flex-col overflow-hidden ${sheet ? 'h-full max-w-lg !rounded-none animate-sheet-in' : `${maxWidth} max-h-[90vh]`}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h2 id={titleId} className="text-base font-extrabold text-slate-900">{title}</h2>
          <button
            type="button"
            data-modal-close
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5" data-lenis-prevent>
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/80 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
