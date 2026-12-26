import { useLayoutEffect, useRef, useState } from 'react';

/**
 * The one switch inside a page: its parts, or another way to see the same thing. The highlight slides to the
 * chosen option, and a row that is wider than the screen scrolls to it. A count says how much waits inside.
 * options: [{ value, label, count }]
 */
export default function Segmented({ options, value, onChange, label, className = '' }) {
  const ref = useRef(null);
  const [pill, setPill] = useState(null);

  useLayoutEffect(() => {
    const measure = () => {
      const active = ref.current?.querySelector('[aria-pressed="true"]');
      setPill(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    // Fonts arriving or the window resizing changes the button widths.
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [value, options]);

  // The open one is always in sight, also when a link opened it.
  useLayoutEffect(() => {
    const row = ref.current;
    const active = row.querySelector('[aria-pressed="true"]');
    if (active && row.scrollWidth > row.clientWidth) row.scrollTo({ left: active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' });
  }, [value, options.length]);

  return (
    <div ref={ref} role="group" aria-label={label} className={`relative inline-flex max-w-full overflow-x-auto rounded-lg bg-surface-3 p-0.5 [scrollbar-width:none] ${className}`}>
      {pill && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 left-0 top-0.5 rounded-[calc(var(--radius-lg)-2px)] bg-raised shadow-raised transition-[transform,width] duration-200 ease-ws"
          style={{ transform: `translateX(${pill.left}px)`, width: pill.width }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`relative z-10 min-h-10 flex-1 shrink-0 whitespace-nowrap px-3.5 text-xs font-medium transition-colors lg:min-h-8 lg:px-3 ${value === option.value ? 'text-fg' : 'text-fg-2 hover:text-fg'}`}
        >
          {option.label}{option.count > 0 && <span className="ml-1.5 tabular-nums text-fg-2">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
