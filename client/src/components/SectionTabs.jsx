import { NavLink, useSearchParams } from 'react-router-dom';
import useSection from '../hooks/useSection';
import { useIsPhone } from '../hooks/useIsPhone';
import PageTitle from './PageTitle';

/** A section's title and the tabs across its screens (utils/sections.js). It stays put while the screen below changes. */
export default function SectionTabs() {
  const section = useSection();
  const isPhone = useIsPhone();
  const [params] = useSearchParams();
  // On a phone an open part of the settings is a page of its own, with its own title.
  if (!section || (isPhone && section.title === 'Settings' && params.get('show'))) return null;

  return (
    <div className="pt-4 sm:pt-6">
      <div className="px-4 sm:px-6 lg:px-8"><PageTitle>{section.title}</PageTitle></div>
      <nav aria-label="Section" className="mt-2 flex gap-6 overflow-x-auto border-b border-line px-4 sm:px-6 lg:px-8 scrollbar-thin">
        {section.tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            end
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 py-3 text-sm font-medium transition-colors ${
                isActive ? 'border-fg text-fg' : 'border-transparent text-fg-3 hover:text-fg'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
