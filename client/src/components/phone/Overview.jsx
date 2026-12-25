/**
 * Phones: what is going on here, before the list that shows it in detail. One sentence, then the
 * whole list as one bar with a count for each part. With `onSelect`, a part filters the list below;
 * pressing it again shows everything.
 * headline: leave it out when it would only repeat the counts.
 * segments: [{ key, label, value, bar }] where `bar` is a background class.
 */
export default function Overview({ headline, note, segments = [], selected = null, onSelect }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  const count = (s) => (
    <>
      <span className="flex items-center gap-1.5 text-lg font-medium leading-none tabular-nums text-fg">
        <span className={`h-2 w-2 shrink-0 rounded-[2px] ${s.bar}`} aria-hidden="true" />{s.value}
      </span>
      <span className="mt-1.5 block text-xs leading-tight text-fg-3">{s.label}</span>
    </>
  );

  return (
    <section aria-label="Overview" className="lg:hidden">
      {headline && <p className="text-base font-medium text-fg">{headline}</p>}
      {note && <p className={`text-sm text-fg-3 ${headline ? 'mt-0.5' : ''}`}>{note}</p>}
      {total > 0 && (
        <>
          <div className={`flex h-2.5 ${headline || note ? 'mt-3' : ''} gap-0.5 overflow-hidden rounded-[2px]`} aria-hidden="true">
            {segments.filter((s) => s.value > 0).map((s) => (
              <span key={s.key} className={`h-full transition-[flex-grow,opacity] duration-300 ease-ws ${s.bar} ${selected && selected !== s.key ? 'opacity-30' : ''}`} style={{ flexGrow: s.value, flexBasis: 0 }} />
            ))}
          </div>
          <div className="mt-1 grid auto-cols-fr grid-flow-col gap-2">
            {segments.map((s) => (onSelect ? (
              <button
                key={s.key}
                type="button"
                aria-pressed={selected === s.key}
                disabled={s.value === 0 && selected !== s.key}
                onClick={() => onSelect(selected === s.key ? null : s.key)}
                className={`border-b-2 py-2.5 text-left active:opacity-60 ${selected === s.key ? 'border-fg' : 'border-transparent'}`}
              >
                {count(s)}
              </button>
            ) : <div key={s.key} className="py-2.5">{count(s)}</div>))}
          </div>
        </>
      )}
    </section>
  );
}
