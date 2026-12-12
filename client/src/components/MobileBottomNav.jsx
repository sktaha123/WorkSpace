import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { HomeIcon, TasksIcon, ProjectsIcon, ChatIcon, AttendanceIcon } from './Icons';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Home', icon: HomeIcon },
  { path: '/tasks', label: 'Tasks', icon: TasksIcon },
  { path: '/projects', label: 'Projects', icon: ProjectsIcon },
  { path: '/chat', label: 'Chat', icon: ChatIcon },
  { path: '/attendance', label: 'Time', icon: AttendanceIcon },
];

export default function MobileBottomNav() {
  const location = useLocation();

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/90 border-t border-slate-200/80 px-2 py-1.5 md:hidden shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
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
              <div className={`p-1 rounded-xl transition ${isActive ? 'bg-brand text-white' : ''}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
