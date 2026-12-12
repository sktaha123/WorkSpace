/**
 * Title, one line of context and the page's actions.
 * Stacks on narrow screens so actions never squeeze the title.
 */
export default function PageHeader({ title, description, actions }) {
  return (
    <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight leading-tight">{title}</h1>
        {description && <p className="text-sm text-slate-500 font-medium mt-1">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 lg:shrink-0">{actions}</div>}
    </header>
  );
}
