/** Parts side by side in one bar. parts: [{ key, value, color }]. `max` is the longest bar in the list, so rows compare. */
export default function PartBar({ parts, max, label }) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <span className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3" role="img" aria-label={label}>
      {shown.map((p) => <span key={p.key} className="ws-fill h-full rounded-full transition-[width] duration-300 ease-ws" style={{ width: `${Math.max(2, (p.value / Math.max(1, max)) * 100)}%`, background: p.color }} />)}
    </span>
  );
}
