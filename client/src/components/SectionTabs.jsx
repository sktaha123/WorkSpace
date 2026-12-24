import { NavLink } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';

/** Tabs across the screens of one section (utils/sections.js). Tabs the role cannot use are hidden. */
export default function SectionTabs({ tabs }) {
  const { role, isSuperAdmin } = usePermissions();
  const visible = tabs.filter((tab) => !tab.roles || isSuperAdmin || tab.roles.includes(role));
  if (visible.length < 2) return null;

  return (
    <nav aria-label="Section" className="flex overflow-x-auto max-lg:mx-4 max-lg:mt-1 max-lg:rounded-xl max-lg:bg-surface-3 max-lg:p-1 sm:max-lg:mx-6 lg:gap-5 lg:border-b lg:border-line lg:px-8 scrollbar-thin">
      {visible.map((tab) => (
        <NavLink
          key={tab.path}
          to={tab.path}
          end
          className={({ isActive }) =>
            `whitespace-nowrap text-sm font-medium transition-colors max-lg:flex-1 max-lg:rounded-lg max-lg:px-3 max-lg:py-2 max-lg:text-center lg:-mb-px lg:border-b-2 lg:py-3 ${
              isActive ? 'border-fg text-fg max-lg:bg-surface' : 'border-transparent text-fg-3 hover:text-fg'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
