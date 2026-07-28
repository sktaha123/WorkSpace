import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, CheckSquare, FolderKanban, MessageSquare, Clock } from 'lucide-react';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { path: '/tasks', label: 'Tasks', icon: CheckSquare },
  { path: '/projects', label: 'Projects', icon: FolderKanban },
  { path: '/chat', label: 'Chat', icon: MessageSquare },
  { path: '/attendance', label: 'Time', icon: Clock },
];

export default function MobileBottomNav() {
  const location = useLocation();

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/90 backdrop-blur-lg border-t border-slate-200/80 px-2 py-1.5 md:hidden shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
      <nav className="flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-all duration-200 min-w-[56px] min-h-[44px] ${
                isActive
                  ? 'text-slate-950 font-extrabold scale-105'
                  : 'text-slate-400 hover:text-slate-600 font-semibold'
              }`}
            >
              <div className={`p-1 rounded-xl transition ${isActive ? 'bg-[#a3e635] text-slate-950' : ''}`}>
                <Icon className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
