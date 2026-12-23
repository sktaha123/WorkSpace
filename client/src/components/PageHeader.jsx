/**
 * Title, one line of context and the page's actions.
 * On phones the context line is dropped, unless it says something about today (`keepDescription`), and
 * the actions sit in one row that scrolls sideways, so content starts near the top of the screen.
 */
export default function PageHeader({ title, description, actions, keepDescription = false }) {
  return (
    <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display font-medium text-[34px] tracking-[-0.025em] leading-[1.1] text-fg lg:text-[38px]">{title}</h1>
        {description && <p className={`mt-1 text-sm text-fg-3 ${keepDescription ? '' : 'max-lg:hidden'}`}>{description}</p>}
      </div>
      {actions && <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 empty:hidden max-lg:*:shrink-0 sm:-mx-6 sm:px-6 lg:mx-0 lg:shrink-0 lg:flex-wrap lg:overflow-visible lg:px-0">{actions}</div>}
    </header>
  );
}
