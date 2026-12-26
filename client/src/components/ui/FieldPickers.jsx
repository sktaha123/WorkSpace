import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, dayText } from '../../utils/days';

const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const GAP = 4;
const MANY = 10; // from this many choices there is a box to search them
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Puts a value in a field the way a person does, so React and the form hear of it. */
function fill(field, value) {
  const proto = field.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  if (field.value === value) return;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, value);
  field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

function Choices({ field, onDone }) {
  const [query, setQuery] = useState('');
  const all = [...field.options].filter((o) => !o.hidden).map((o) => ({ value: o.value, label: o.text, off: o.disabled, chosen: o.selected }));
  const shown = query ? all.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())) : all;
  const [at, setAt] = useState(() => Math.max(0, all.findIndex((o) => o.chosen)));
  const list = useRef(null);
  const searches = all.length > MANY;
  const typed = useRef({ text: '', when: 0 });

  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [at, query]);
  const choose = (o) => { if (o && !o.off) { fill(field, o.value); onDone(); } };
  const onKeyDown = (e) => {
    const last = shown.length - 1;
    const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key];
    if (to !== undefined && !(searches && (e.key === 'Home' || e.key === 'End'))) { e.preventDefault(); setAt(to); return; }
    if (e.key === 'Enter' || (e.key === ' ' && !searches)) { e.preventDefault(); choose(shown[at]); return; }
    if (e.key === 'Tab') { e.preventDefault(); onDone(); return; }
    if (!searches && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.when < 700 ? typed.current.text : '') + e.key.toLowerCase(), when: now };
      const found = shown.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setAt(found);
    }
  };

  return (
    <div onKeyDown={onKeyDown}>
      {searches && (
        <div className="border-b border-line p-1.5">
          <input data-start value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} aria-label="Search the list" placeholder="Search" className="w-full bg-transparent px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-fg-3 focus-visible:!outline-none" />
        </div>
      )}
      <ul ref={list} data-start={searches ? undefined : true} tabIndex={-1} role="listbox" aria-label={field.getAttribute('aria-label') || field.labels?.[0]?.innerText || 'Choices'} aria-activedescendant={shown[at] && `pick-${at}`} className="max-h-72 overflow-y-auto p-1.5 outline-none" data-lenis-prevent>
        {shown.map((o, i) => (
          <li
            key={`${o.value}-${o.label}`} id={`pick-${i}`} role="option" aria-selected={o.chosen} aria-disabled={o.off || undefined}
            onPointerMove={() => setAt(i)} onClick={() => choose(o)}
            className={`flex min-h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm ${o.off ? 'text-fg-3 opacity-60' : 'text-fg'} ${i === at ? 'bg-surface-2' : ''}`}
          >
            <span className="min-w-0 flex-1 break-words">{o.label}</span>
            {o.chosen && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
          </li>
        ))}
        {!shown.length && <li className="px-2.5 py-2 text-sm text-fg-3">Nothing found</li>}
      </ul>
    </div>
  );
}

const monthOf = (day) => day.slice(0, 7);
const moveMonth = (month, by) => { const [y, m] = month.split('-').map(Number); return dayKey(new Date(y, m - 1 + by, 1)).slice(0, 7); };

function Month({ field, onDone }) {
  const today = dayKey(new Date());
  const { value, min, max, required } = field;
  const off = (day) => (min && day < min) || (max && day > max);
  const [at, setAt] = useState(value || (min && min > today ? min : today));
  const [month, setMonth] = useState(monthOf(at));
  const grid = useRef(null);
  const byKeys = useRef(false);

  useEffect(() => { if (byKeys.current) grid.current?.querySelector(`[data-day="${at}"]`)?.focus(); }, [at, month]);
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // weeks start on Monday
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const choose = (day) => { if (!off(day)) { fill(field, day); onDone(); } };
  const go = (day) => { byKeys.current = true; setAt(day); setMonth(monthOf(day)); };
  const turn = (by) => { byKeys.current = false; setMonth(moveMonth(month, by)); };
  const onKeyDown = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (by) { e.preventDefault(); go(addDays(at, by)); }
    if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); go(`${moveMonth(monthOf(at), e.key === 'PageUp' ? -1 : 1)}-01`); }
  };
  const arrow = 'flex h-8 w-8 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-2';

  return (
    <div className="w-[272px] p-3" role="group" aria-label="Choose a day">
      <div className="flex items-center justify-between pl-1.5">
        <p className="text-sm font-medium text-fg" aria-live="polite">{dayText(`${month}-01`, { month: 'long', year: 'numeric' })}</p>
        <span className="flex">
          <button type="button" className={arrow} onClick={() => turn(-1)} aria-label="Month before"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" className={arrow} onClick={() => turn(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
        </span>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-2xs text-fg-3" aria-hidden="true">{WEEK.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div ref={grid} className="grid grid-cols-7 gap-y-0.5" onKeyDown={onKeyDown}>
        {days.map((day, i) => (
          <button
            key={day} type="button" data-day={day} data-start={day === at ? true : undefined} disabled={off(day)} tabIndex={day === at ? 0 : -1}
            aria-label={dayText(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} aria-pressed={day === value} aria-current={day === today ? 'date' : undefined}
            onClick={() => choose(day)} style={i ? undefined : { gridColumnStart: lead + 1 }}
            className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-xs tabular-nums transition-colors disabled:text-fg-3 disabled:opacity-40 ${day === value ? 'bg-inverse font-medium text-inverse-fg' : `text-fg enabled:hover:bg-surface-2 ${day === today ? 'font-semibold ring-1 ring-inset ring-line-strong' : ''}`}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t border-line pt-2">
        <button type="button" disabled={off(today)} onClick={() => choose(today)} className="rounded-lg px-2 py-1.5 text-xs font-medium text-fg-2 hover:text-fg disabled:opacity-40">Today</button>
        {!required && value && <button type="button" onClick={() => { fill(field, ''); onDone(); }} className="rounded-lg px-2 py-1.5 text-xs font-medium text-fg-2 hover:text-fg">Clear</button>}
      </div>
    </div>
  );
}

/** The open list or calendar, under its field and inside the window. */
function Panel({ field, focus, onDone }) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  const isList = field.tagName === 'SELECT';

  useLayoutEffect(() => {
    const box = field.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    const below = box.bottom + GAP + h <= window.innerHeight - 8 || box.top < h;
    setAt({ left: Math.max(8, Math.min(box.left, window.innerWidth - w - 8)), top: below ? Math.max(8, Math.min(box.bottom + GAP, window.innerHeight - h - 8)) : box.top - GAP - h });
    if (focus) ref.current.querySelector('[data-start]')?.focus({ preventScroll: true });
  }, [field, focus]);

  return createPortal(
    <div ref={ref} data-field-picker className={`fixed z-[70] rounded-2xl border border-line bg-surface shadow-pop ${at ? 'animate-slide-down' : 'opacity-0'}`} style={{ left: 0, top: 0, ...at, ...(isList && { minWidth: Math.max(160, field.offsetWidth), maxWidth: Math.max(320, field.offsetWidth) }) }}>
      {isList ? <Choices field={field} onDone={onDone} /> : <Month field={field} onDone={onDone} />}
    </div>,
    document.body,
  );
}

const pickable = (el) => (el instanceof Element && !el.disabled && !el.readOnly && (el.matches('select:not([multiple])') || el.matches('input[type="date"]')) ? el : null);

/**
 * On computers every <select> and date field opens a list or a calendar in the app's own look. The fields stay
 * ordinary ones: labels, forms, typing and screen readers work as always, and a phone keeps its own wheels.
 * Mounted once, in App.jsx, and not on phones.
 */
export default function FieldPickers() {
  const [open, setOpen] = useState(null); // { field, focus, top }
  const now = useRef(null);
  now.current = open;

  useEffect(() => {
    const close = (back) => {
      const { field } = now.current || {};
      setOpen(null);
      if (back && field?.isConnected) field.focus({ preventScroll: true });
    };
    const inside = (target) => target instanceof Element && target.closest('[data-field-picker]');
    const onMouseDown = (e) => {
      if (inside(e.target)) return;
      const field = pickable(e.target);
      const same = field && now.current?.field === field;
      if (now.current) close(false);
      if (field?.tagName !== 'SELECT' || e.button) return;
      e.preventDefault(); // the browser's own list
      field.focus({ preventScroll: true });
      if (!same) show(field, true);
    };
    const onClick = (e) => {
      const field = pickable(e.target);
      if (field?.type !== 'date' || !e.detail) return;
      e.preventDefault(); // the browser's own calendar
      show(field, false); // the day can still be typed
    };
    const onKeyDown = (e) => {
      if (now.current && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(true); return; }
      if (now.current && !inside(e.target)) { if (e.key !== 'Shift') close(false); }
      const field = pickable(e.target);
      if (!field || e.ctrlKey || e.metaKey) return;
      const opens = field.type === 'date' ? e.key === ' ' || (e.altKey && e.key === 'ArrowDown') : [' ', 'ArrowDown', 'ArrowUp'].includes(e.key);
      if (opens) { e.preventDefault(); show(field, true); }
    };
    // Only when the field itself has moved away from under its list.
    const onScroll = () => { if (now.current && Math.abs(now.current.field.getBoundingClientRect().top - now.current.top) > 4) close(false); };
    const show = (field, focus) => setOpen({ field, focus, top: field.getBoundingClientRect().top });
    const onResize = () => close(false);
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (!open || !open.field.isConnected) return null;
  const done = () => { setOpen(null); open.field.focus({ preventScroll: true }); };
  return <Panel key={open.field.id || open.field.getAttribute('aria-label')} field={open.field} focus={open.focus} onDone={done} />;
}
