import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useConfirm } from '../context/confirmStore';
import { useIsPhone } from '../hooks/useIsPhone';
import { leave } from '../utils/leaving';
import useDrag from '../hooks/useDrag';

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
 *
 * Phones: dragging the top of the panel down closes it. Closing by drag, backdrop, X or Escape asks first when
 * something was typed; a form's own Cancel button does not.
 */
export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md', footer, variant = 'dialog' }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const topRef = useRef(null);
  const wholeRef = useRef(null);
  const typed = useRef(false);
  const isPhone = useIsPhone();
  const confirm = useConfirm();

  useEffect(() => { typed.current = false; }, [isOpen]);

  const requestClose = async () => {
    const hasText = () => [...(dialogRef.current?.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea') || [])].some((el) => el.value.trim());
    if (isPhone && typed.current && hasText()
      && !(await confirm({ title: 'Discard what you typed?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', tone: 'danger' }))) return;
    onClose();
  };

  const slideTo = (distance, animate) => {
    const panel = dialogRef.current;
    if (!panel) return;
    panel.style.transition = animate ? 'transform 200ms var(--ease-ws)' : 'none';
    panel.style.animation = 'none';
    panel.style.transform = distance ? `translateY(${distance}px)` : '';
  };
  useDrag(topRef, isOpen && isPhone, {
    axis: 'y',
    onMove: (distance) => slideTo(distance, false),
    onEnd: (distance, speed) => {
      if (distance > 110 || (distance > 30 && speed > 0.5)) requestClose();
      slideTo(0, true); // back up when the person keeps editing; a closed panel is gone anyway
    },
  });

  // Leaves the way it came.
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const node = wholeRef.current;
    return () => leave(node, 'ws-leaving');
  }, [isOpen]);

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
      if (e.key === 'Escape') { requestClose(); return; }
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
  }, [isOpen, onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const sheet = variant === 'sheet';

  return createPortal(
    <div
      ref={wholeRef}
      className={`fixed inset-0 z-50 flex bg-black/50 animate-fade-in ${sheet ? 'items-end lg:justify-end' : 'items-end justify-center sm:items-center sm:p-4'}`}
      onClick={e => { if (e.target === e.currentTarget) requestClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onInput={(e) => { if (dialogRef.current?.contains(e.target)) typed.current = true; }}
        className={`ws-panel flex w-full flex-col overflow-hidden p-0 shadow-pop max-sm:!max-w-none max-sm:!rounded-b-none max-sm:!rounded-t-[20px] max-sm:!border-x-0 max-sm:!border-b-0 max-sm:animate-sheet-up ${sheet ? 'max-h-[94dvh] sm:h-full sm:max-h-none sm:max-w-lg sm:!rounded-none sm:animate-sheet-in sm:ml-auto' : `${maxWidth} max-h-[90dvh] sm:animate-pop-in`}`}
      >
        {/* Phones: the handle, and the part of the panel that can be dragged down */}
        <div ref={topRef} className="shrink-0 max-lg:touch-none">
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between px-5 py-3 sm:border-b sm:border-line sm:py-3.5">
          <h2 id={titleId} className="text-base font-semibold text-fg">{title}</h2>
          <button
            type="button"
            data-modal-close
            onClick={requestClose}
            className="p-1.5 rounded-lg hover:bg-surface-2 text-fg-3 hover:text-fg transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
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
