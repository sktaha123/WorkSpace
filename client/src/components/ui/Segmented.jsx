import { useLayoutEffect, useRef, useState } from 'react';

/** A small switch between views. The highlight slides to the chosen option. */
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
  }, [value, options.length]);

  return (
    <div ref={ref} role="group" aria-label={label} className={`relative inline-flex rounded-xl border border-line bg-surface-2 p-1 ${className}`}>
      {pill && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 top-1 rounded-lg border border-line-strong bg-surface transition-[left,width] duration-300 ease-spring"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`relative z-10 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${value === option.value ? 'text-fg' : 'text-fg-3 hover:text-fg'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
