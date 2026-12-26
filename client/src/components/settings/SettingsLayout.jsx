import { createContext, use, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useIsPhone } from '../../hooks/useIsPhone';

// Shared by the pages where someone edits something once in a while. One section is open at a time: on a computer next
// to the list of sections, on a phone the list comes first and opens one. The open one is in the address (?show=).
const Open = createContext(undefined);

/** `sections` is [{ id, label, hint }]. `header` is the page's own; on a phone it goes with the list. */
export default function SettingsLayout({ sections, header, children }) {
  const isPhone = useIsPhone();
  const [params, setParams] = useSearchParams();
  const asked = sections.find((section) => section.id === params.get('show'))?.id;
  const current = asked || (isPhone ? null : sections[0]?.id);
  const top = useRef(null);

  // Each section starts at its top.
  useEffect(() => { top.current?.closest('main')?.scrollTo(0, 0); }, [current]);

  // On a phone the back button returns to the list. On a computer it leaves the page.
  const open = (id) => setParams({ show: id }, { replace: !isPhone });

  return (
    <div ref={top} className="space-y-6 sm:space-y-8">
      {(!isPhone || !current) && header}
      <div className="grid items-start gap-y-6 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-14">
        {isPhone ? !current && (
          <nav aria-label="Sections on this page">
            <ul className="ws-section divide-y divide-line border-y border-line">
              {sections.map(({ id, label, hint }) => (
                <li key={id}>
                  <button type="button" onClick={() => open(id)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-fg">{label}</span>
                      {hint && <span className="block truncate text-xs text-fg-3">{hint}</span>}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : (
          <nav className="sticky top-4" aria-label="Sections on this page">
            <ul className="space-y-px">
              {sections.map(({ id, label }) => (
                <li key={id}>
                  <button
                    type="button" aria-current={current === id ? 'true' : undefined} onClick={() => open(id)}
                    className={`relative block w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${current === id ? 'bg-surface-2 font-medium text-fg' : 'text-fg-3 hover:text-fg'}`}
                  >
                    {current === id && <span aria-hidden="true" className="absolute bottom-1.5 left-0 top-1.5 w-0.5 bg-accent-text" />}
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="min-w-0"><Open value={current}>{children}</Open></div>
      </div>
    </div>
  );
}

/** Stays in the page when another one is open, so what was typed in it is kept. */
export function SettingsSection({ id, title, description, footer, children }) {
  const open = use(Open);
  const Title = useIsPhone() && open === id ? 'h1' : 'h2'; // there it is a page of its own
  return (
    <section id={id} hidden={open !== undefined && open !== id} aria-labelledby={`${id}-title`} className="ws-section overflow-hidden">
      <header className="border-b border-line px-4 py-3 sm:px-5">
        <Title id={`${id}-title`} className="text-base font-semibold text-fg">{title}</Title>
        {description && <p className="mt-0.5 text-xs text-fg-3">{description}</p>}
      </header>
      <div className="divide-y divide-line">{children}</div>
      {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/50 px-4 py-3 sm:px-5">{footer}</footer>}
    </section>
  );
}

export function SettingsRow({ label, description, htmlFor, children }) {
  return (
    <div className="grid gap-1.5 px-4 py-3.5 sm:px-5 md:grid-cols-[220px_minmax(0,1fr)] md:gap-6">
      <div className="md:pt-2">
        <label htmlFor={htmlFor} className="block text-sm font-medium text-fg">{label}</label>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-fg-3">{description}</p>}
      </div>
      <div className="flex min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
