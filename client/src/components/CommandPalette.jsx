import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, LayoutDashboard, FolderKanban, CheckSquare, Building, Clock, CalendarDays, MessageSquare, UserPlus, X } from 'lucide-react';

const commands = [
  { label: 'Overview Dashboard', path: '/dashboard', icon: LayoutDashboard, category: 'Navigation' },
  { label: 'Projects & Workflows', path: '/projects', icon: FolderKanban, category: 'Navigation' },
  { label: 'Tasks Board', path: '/tasks', icon: CheckSquare, category: 'Navigation' },
  { label: 'Departments & Roles', path: '/departments', icon: Building, category: 'Navigation' },
  { label: 'Attendance Tracker', path: '/attendance', icon: Clock, category: 'HR' },
  { label: 'Leave Requests', path: '/leaves', icon: CalendarDays, category: 'HR' },
  { label: 'Realtime Chat', path: '/chat', icon: MessageSquare, category: 'Communication' },
  { label: 'Team Members', path: '/members', icon: UserPlus, category: 'Team' },
];

export default function CommandPalette({ isOpen, onClose }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else setQuery('');
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = commands.filter((cmd) =>
    cmd.label.toLowerCase().includes(query.toLowerCase()) ||
    cmd.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div
        className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="p-4 flex items-center gap-3 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search destination..."
            className="w-full text-base outline-none text-slate-900 placeholder:text-slate-400 bg-transparent font-medium"
          />
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-3 space-y-1">
          {filtered.length > 0 ? (
            filtered.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.path}
                  onClick={() => {
                    navigate(cmd.path);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl text-left hover:bg-slate-100/80 transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-slate-100 group-hover:bg-[#a3e635] text-slate-700 group-hover:text-slate-950 transition">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 leading-none">{cmd.label}</p>
                      <p className="text-xs text-slate-400 mt-1">{cmd.category}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-400 group-hover:text-slate-700">Jump to →</span>
                </button>
              );
            })
          ) : (
            <div className="p-8 text-center text-slate-400">
              <p className="text-sm">No commands found matching "{query}"</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-between items-center text-xs text-slate-400">
          <span>Tip: Press <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-semibold text-slate-600">Esc</kbd> to exit</span>
          <span className="font-semibold text-slate-500">WorkSphere Command Suite</span>
        </div>
      </div>
    </div>
  );
}
