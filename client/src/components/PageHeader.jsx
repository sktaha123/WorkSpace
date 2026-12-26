import useSection from '../hooks/useSection';
import PageTitle from './PageTitle';

/**
 * Title, one line of context and the page's actions.
 * On phones the context line is dropped, unless it says something about today (`keepDescription`), and
 * the actions wrap, so none is ever cut off at the edge of the screen. On a page with section tabs the
 * section's title stands above those (SectionTabs.jsx), so here the title is only for screen readers.
 */
export default function PageHeader({ title, description, actions, keepDescription = false }) {
  const named = Boolean(useSection());
  const quiet = named && !actions && !(description && keepDescription);
  return (
    <header className={`flex flex-col justify-between gap-3 lg:flex-row lg:items-center ${quiet ? 'max-lg:sr-only' : ''}`}>
      <div className="min-w-0">
        {named ? <h2 className="sr-only">{title}</h2> : <PageTitle>{title}</PageTitle>}
        {description && <p className={`text-sm text-fg-3 ${named ? '' : 'mt-1'} ${keepDescription ? '' : 'max-lg:hidden'}`}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 empty:hidden lg:shrink-0">{actions}</div>}
    </header>
  );
}
