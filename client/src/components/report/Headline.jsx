/** The answer first, in one sentence, then the numbers behind it. keys: [{ label, value, color }], empty ones left out. */
export default function Headline({ children, note, keys = [] }) {
  const shown = keys.filter((k) => k.value > 0);
  return (
    <section aria-label="Overview">
      <p className="text-2xl font-semibold tracking-tight text-fg">{children}</p>
      {note && <p className="mt-1 text-sm text-fg-3">{note}</p>}
      {shown.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-fg-3">
          {shown.map((k) => (
            <li key={k.label} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: k.color }} aria-hidden="true" />
              <span className="font-medium tabular-nums text-fg">{k.value.toLocaleString()}</span>{k.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
