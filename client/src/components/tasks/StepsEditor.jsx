import { useRef } from 'react';
import { X } from 'lucide-react';

const MAX_STEPS = 30; // as on the server (server/utils/steps.js)

/** Steps written one under the other. There is always one empty line to go on with. A pasted list becomes one step per line. */
export default function StepsEditor({ id, value, onChange, placeholder = 'Clean the filter' }) {
  const box = useRef(null);
  const lines = value.length < MAX_STEPS ? [...value, ''] : value;
  const write = (index, text) => {
    const next = [...value];
    next[index] = text;
    onChange(next);
  };
  const focus = (index) => requestAnimationFrame(() => box.current?.querySelectorAll('input')[index]?.focus());
  const remove = (index) => { onChange(value.filter((_, i) => i !== index)); focus(Math.max(0, index - 1)); };
  const onKeyDown = (index) => (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (e.target.value.trim()) focus(index + 1); }
    if (e.key === 'Backspace' && !e.target.value && index < value.length) { e.preventDefault(); remove(index); }
  };
  const onPaste = (index) => (e) => {
    const pasted = e.clipboardData.getData('text').split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
    if (pasted.length < 2) return;
    e.preventDefault();
    onChange([...value.slice(0, index), ...pasted, ...value.slice(index + (value[index] ? 0 : 1))].slice(0, MAX_STEPS));
  };

  return (
    <ol ref={box} className="border-t border-line">
      {lines.map((line, i) => (
        <li key={i} className="flex min-h-12 items-center gap-3 border-b border-line">
          <span className="w-5 shrink-0 text-right tabular-nums text-xs text-fg-3" aria-hidden="true">{i + 1}</span>
          <input
            id={i === 0 ? id : undefined} value={line} maxLength={160} autoComplete="off" enterKeyHint="next" aria-label={`Step ${i + 1}`}
            onChange={(e) => write(i, e.target.value)} onKeyDown={onKeyDown(i)} onPaste={onPaste(i)}
            placeholder={i === 0 ? placeholder : 'Next step'}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-fg outline-none placeholder:text-fg-3 focus-visible:!outline-none"
          />
          {i < value.length && (
            <button type="button" onClick={() => remove(i)} aria-label={`Remove step ${i + 1}`} className="flex h-11 w-11 shrink-0 items-center justify-center text-fg-3 hover:text-bad"><X className="h-4 w-4" /></button>
          )}
        </li>
      ))}
    </ol>
  );
}
