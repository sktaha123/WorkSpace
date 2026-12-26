import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsPhone } from '../../hooks/useIsPhone';
import Modal from '../Modal';

const GAP = 6;

/** The open panel on a computer: under its button, inside the window. Closes on Escape, a click elsewhere or a scroll of the page. */
function Panel({ anchor, onClose, label, menu, width, children }) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);

  useLayoutEffect(() => {
    const button = anchor.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    const below = button.bottom + GAP + h <= window.innerHeight - 8;
    setAt({
      left: Math.max(8, Math.min(button.right - w, window.innerWidth - w - 8)),
      top: below ? button.bottom + GAP : Math.max(8, button.top - GAP - h),
    });
  }, [anchor]);

  useEffect(() => {
    const button = anchor.current;
    ref.current.querySelector('[data-autofocus], [role="menuitem"]')?.focus({ preventScroll: true });
    const picking = (el) => el instanceof Element && el.closest('[data-field-picker]'); // a list opened from inside (FieldPickers.jsx)
    const outside = (e) => { if (!picking(e.target) && !ref.current?.contains(e.target) && !button.contains(e.target)) onClose(); };
    const scrolled = (e) => { if (!picking(e.target) && !ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); anchor.current?.focus(); return; }
    if (!menu || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const items = [...ref.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return createPortal(
    <div
      ref={ref} role={menu ? 'menu' : 'group'} aria-label={label} data-popover onKeyDown={onKeyDown}
      onBlur={(e) => { if (e.relatedTarget && !e.relatedTarget.closest('[data-field-picker]') && !e.currentTarget.contains(e.relatedTarget) && e.relatedTarget !== anchor.current) onClose(); }}
      className={`fixed z-[60] rounded-2xl border border-line bg-surface shadow-pop ${width} ${at ? 'animate-slide-down' : 'opacity-0'}`}
      style={at || { left: 0, top: 0 }}
    >
      {children}
    </div>,
    document.body,
  );
}

/**
 * A button and what it opens: a small panel under it on a computer, a sheet from the bottom on a phone.
 * `button` receives the props to put on the button. `children` receives a function that closes.
 */
export default function Popover({ label, menu = false, width = 'w-56', button, children }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const isPhone = useIsPhone();
  const [close] = useState(() => () => setOpen(false));

  return (
    <>
      {button({ ref: anchor, type: 'button', 'aria-haspopup': menu && !isPhone ? 'menu' : 'dialog', 'aria-expanded': open, onClick: () => setOpen((v) => !v) })}
      {isPhone ? <Modal isOpen={open} onClose={close} title={label}>{children(close)}</Modal>
        : open && <Panel anchor={anchor} onClose={close} label={label} menu={menu} width={width}>{children(close)}</Panel>}
    </>
  );
}
