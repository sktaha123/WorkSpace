/** A number of days as boxes: what is left, what is asked for now, and what is used. */
export default function Boxes({ left, asked = 0, limit, label, small = false }) {
  const kind = (n) => (n < left - asked ? 'bg-ok' : n < left ? 'bg-ok-soft shadow-[inset_0_0_0_1.5px_var(--ws-ok)]' : 'bg-surface-3');
  return (
    <span className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(limit, small ? 12 : 6)}, minmax(0, 1fr))` }} role="img" aria-label={label}>
      {Array.from({ length: limit }, (_, n) => <i key={n} className={`rounded-[3px] ${small ? 'h-2.5' : 'h-3.5 lg:h-5'} ${kind(n)}`} />)}
    </span>
  );
}
