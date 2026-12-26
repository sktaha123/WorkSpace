import { NavLink } from 'react-router-dom';
import useSectionTabs from '../hooks/useSectionTabs';

/** Tabs across the screens of one section (utils/sections.js). Tabs the role or the company does not use are hidden. */
export default function SectionTabs() {
  const tabs = useSectionTabs();
  if (!tabs.length) return null;

  return (
    <nav aria-label="Section" className="flex gap-5 overflow-x-auto border-b border-line px-4 sm:px-6 lg:px-8 scrollbar-thin">
      {tabs.map((tab) => (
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
  );
}
