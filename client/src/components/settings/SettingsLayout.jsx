import { useEffect, useState } from 'react';

// Shared by the pages where someone edits something once in a while: a list of the
// page's sections on the side, then the sections as rows of label and control.

export default function SettingsLayout({ sections, children }) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const ids = sections.map((section) => section.id).join(',');

  // Marks the section being read.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: '0px 0px -60% 0px' },
    );
    ids.split(',').forEach((id) => {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [ids]);

  return (
    <div className="grid items-start gap-y-8 lg:gap-x-14 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-8">
      <nav className="sticky top-4 hidden lg:block" aria-label="Sections on this page">
        <ul className="space-y-px">
          {sections.map((section) => (
            <li key={section.id}>
              <button
                type="button"
                aria-current={current === section.id ? 'true' : undefined}
                onClick={() => { setCurrent(section.id); document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                className={`relative block w-full rounded-lg px-3 py-1.5 text-left text-[13px] transition-colors ${current === section.id ? 'bg-surface-2 font-medium text-fg' : 'text-fg-3 hover:text-fg'}`}
              >
                {current === section.id && <span aria-hidden="true" className="absolute bottom-1.5 left-0 top-1.5 w-0.5 bg-accent-text" />}
                {section.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-4">{children}</div>
    </div>
  );
}

export function SettingsSection({ id, title, description, footer, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="ws-section scroll-mt-4 overflow-hidden">
      <header className="border-b border-line px-4 py-3 sm:px-5">
        <h2 id={`${id}-title`} className="text-sm font-semibold text-fg">{title}</h2>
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
        <label htmlFor={htmlFor} className="block text-[13px] font-medium text-fg">{label}</label>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-fg-3">{description}</p>}
      </div>
      <div className="flex min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
