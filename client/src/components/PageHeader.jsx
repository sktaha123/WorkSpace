/**
 * Title, one line of context and the page's actions.
 * On phones the context line is dropped, unless it says something about today (`keepDescription`), and
 * the actions wrap, so none is ever cut off at the edge of the screen.
 */
export default function PageHeader({ title, description, actions, keepDescription = false }) {
  return (
    <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display font-medium text-4xl tracking-[-0.025em] leading-[1.1] text-fg">{title}</h1>
        {description && <p className={`mt-1 text-sm text-fg-3 ${keepDescription ? '' : 'max-lg:hidden'}`}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 empty:hidden lg:shrink-0">{actions}</div>}
    </header>
  );
}
