import { useIsPhone } from '../hooks/useIsPhone';
import useSection from '../hooks/useSection';
import PageTitle from './PageTitle';

/**
 * Title, one line of context and the page's actions.
 * `more` is the page's MoreMenu: beside the title on phones, last of the actions on computers.
 * On phones the context line is dropped, unless it says something about today (`keepDescription`), and
 * the actions wrap, so none is ever cut off at the edge of the screen. On a page with section tabs the
 * section's title stands above those (SectionTabs.jsx), so here the title is only for screen readers.
 */
export default function PageHeader({ title, description, actions, more, keepDescription = false }) {
  const named = Boolean(useSection());
  const isPhone = useIsPhone();
  const beside = isPhone && !named && more;
  const quiet = named && !actions && !more && !(description && keepDescription);
  return (
    <header className={`flex flex-col justify-between gap-3 lg:flex-row lg:flex-wrap lg:items-center ${quiet ? 'max-lg:sr-only' : ''}`}>
      <div className="min-w-0">
        {named ? <h2 className="sr-only">{title}</h2> : beside ? <div className="flex items-start justify-between gap-3"><PageTitle>{title}</PageTitle>{more}</div> : <PageTitle>{title}</PageTitle>}
        {description && <p className={`text-sm text-fg-3 ${named ? '' : 'mt-1'} ${keepDescription ? '' : 'max-lg:hidden'}`}>{description}</p>}
      </div>
      {(actions || (more && !beside)) && <div className="flex flex-wrap items-center gap-2 empty:hidden">{actions}{!beside && more && <div className="max-lg:ml-auto">{more}</div>}</div>}
    </header>
  );
}
