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
      <span className="flex items-center gap-1.5 text-[1.625rem] font-medium leading-none tracking-[-0.04em] text-fg">
        <span className={`h-2 w-2 shrink-0 rounded-[3px] ${s.bar}`} aria-hidden="true" />{s.value}
      </span>
      <span className="mt-1.5 block text-xs leading-tight text-fg-3">{s.label}</span>
    </>
  );

  return (
    <section aria-label="Overview" className="ws-section p-4 pb-2 lg:hidden">
      {headline && <p className="ws-h">{headline}</p>}
      {note && <p className={`text-sm text-fg-3 ${headline ? 'mt-0.5' : ''}`}>{note}</p>}
      {total > 0 && (
        <>
          <div className={`flex h-4 ${headline || note ? 'mt-4' : ''} gap-1 overflow-hidden rounded-[4px]`} aria-hidden="true">
            {segments.filter((s) => s.value > 0).map((s) => (
              <span key={s.key} className={`h-full transition-[flex-grow,opacity] duration-300 ease-ws ${s.bar} ${selected && selected !== s.key ? 'opacity-30' : ''}`} style={{ flexGrow: s.value, flexBasis: 0 }} />
            ))}
          </div>
          <div className={`mt-1 grid gap-2 ${segments.length > 4 ? 'grid-cols-3' : 'auto-cols-fr grid-flow-col'}`}>
            {segments.map((s) => (onSelect ? (
              <button
                key={s.key}
                type="button"
                aria-pressed={selected === s.key}
                disabled={s.value === 0 && selected !== s.key}
                onClick={() => onSelect(selected === s.key ? null : s.key)}
                className={`flex flex-col border-b-2 py-2.5 text-left active:opacity-60 ${selected === s.key ? 'border-fg' : 'border-transparent'}`}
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
