import useSectionTabs from '../hooks/useSectionTabs';

/**
 * Title, one line of context and the page's actions.
 * On phones the context line is dropped, unless it says something about today (`keepDescription`), and
 * the actions wrap, so none is ever cut off at the edge of the screen. A page under section tabs has its
 * name in the open tab already, so there the title is only for screen readers.
 */
export default function PageHeader({ title, description, actions, keepDescription = false }) {
  const named = useSectionTabs().length > 0;
  const quiet = named && !actions && !(description && keepDescription);
  return (
    <header className={`flex flex-col justify-between gap-3 lg:flex-row lg:items-center ${quiet ? 'max-lg:sr-only' : ''}`}>
      <div className="min-w-0">
        <h1 className={`font-display font-medium text-4xl tracking-[-0.025em] leading-[1.1] text-fg ${named ? 'max-lg:sr-only' : ''}`}>{title}</h1>
        {description && <p className={`text-sm text-fg-3 ${named ? 'lg:mt-1' : 'mt-1'} ${keepDescription ? '' : 'max-lg:hidden'}`}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 empty:hidden lg:shrink-0">{actions}</div>}
    </header>
  );
}
