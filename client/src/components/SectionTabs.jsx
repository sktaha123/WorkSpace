import { NavLink } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';

/** Tabs across the screens of one section (utils/sections.js). Tabs the role cannot use are hidden. */
export default function SectionTabs({ tabs }) {
  const { role, isSuperAdmin } = usePermissions();
  const visible = tabs.filter((tab) => !tab.roles || isSuperAdmin || tab.roles.includes(role));
  if (visible.length < 2) return null;

  return (
    <nav aria-label="Section" className="flex gap-5 overflow-x-auto border-b border-slate-200 px-4 sm:px-6 lg:px-8 scrollbar-thin">
      {visible.map((tab) => (
        <NavLink
          key={tab.path}
          to={tab.path}
          end
          className={({ isActive }) =>
            `-mb-px whitespace-nowrap border-b-2 py-3 text-[13px] font-medium transition-colors ${
              isActive ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
