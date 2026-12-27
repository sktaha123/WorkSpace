import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, User } from 'lucide-react';
import API from '../services/api';
import { okrApi } from '../services/okrApi';
import { mayOpen } from '../utils/sections';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import { useAuth } from '../context/AuthContext';
import {
  AttendanceIcon, ChatIcon, DepartmentsIcon, GoalsIcon, HomeIcon, LeaveIcon, PeopleIcon,
  PlusIcon, ProjectsIcon, ReviewIcon, SearchIcon, SettingsIcon, TasksIcon,
  CalendarIcon, CustomersIcon, PayIcon, CountIcon, ReportsIcon,
} from './Icons';

const PAGES = [
  { label: 'Go to Home', path: '/dashboard', icon: HomeIcon },
  { label: 'Go to Today', path: '/dashboard/day', icon: ReportsIcon, permission: 'REPORTS_SEE' },
  { label: 'Go to Weekly summary', path: '/dashboard/week', feature: 'REPORTS', icon: ReportsIcon, permission: 'REPORTS_SEE' },
  { label: 'Go to Reports', path: '/dashboard/reports', feature: 'REPORTS', icon: ReportsIcon, permission: 'REPORTS_SEE' },
  { label: 'Go to My work', path: '/tasks', icon: TasksIcon },
  { label: 'Go to Calendar', path: '/calendar', icon: CalendarIcon },
  { label: 'Go to Customers', path: '/customers', icon: CustomersIcon, permission: 'CUSTOMERS_SEE' },
  { label: 'Go to Goals', path: '/okrs', feature: 'GOALS', icon: GoalsIcon },
  { label: 'Go to Projects', path: '/projects', feature: 'PROJECTS', icon: ProjectsIcon },
  { label: 'Go to Inbox', path: '/notifications', icon: ReviewIcon },
  { label: 'Go to Reviews', path: '/verifications', icon: ReviewIcon, permission: 'TASKS_APPROVE' },
  { label: 'Go to Members', path: '/members', icon: PeopleIcon },
  { label: 'Go to Departments', path: '/departments', feature: 'DEPARTMENTS', icon: DepartmentsIcon },
  { label: 'Go to Attendance', path: '/attendance', icon: AttendanceIcon },
  { label: 'Go to Leave', path: '/leaves', icon: LeaveIcon },
  { label: 'Go to Chat', path: '/chat', icon: ChatIcon },
  { label: 'Go to Daily count', path: '/counts', icon: CountIcon, counts: true },
  { label: 'Go to Pay', path: '/pay', icon: PayIcon, pays: true },
  { label: 'Go to Work and prices', path: '/work-setup', icon: SettingsIcon, permission: 'WORK_SETUP' },
  { label: 'Go to Company settings', path: '/company-profile', icon: SettingsIcon, permission: ['COMPANY_PROFILE', 'COMPANY_FILES'] },
];

const WORK_LIMIT = 6; // of each kind

// The company's own work, matched here by name. The lists are the ones this person may see anyway.
async function loadWork(companyId, has, sees) {
  const part = (promise) => promise.catch((err) => { console.error('Search:', err); return []; });
  const [tasks, projects, goals, customers] = await Promise.all([
    part(API.get(`/companies/${companyId}/tasks`).then((r) => r.data.tasks || [])),
    has('PROJECTS') ? part(API.get(`/companies/${companyId}/projects`).then((r) => r.data.projects || [])) : [],
    has('GOALS') ? part(okrApi.listObjectives(companyId).then((r) => r.objectives || [])) : [],
    sees ? part(API.get(`/companies/${companyId}/customers`).then((r) => r.data.customers || [])) : [],
  ]);
  return [
    ...tasks.map((t) => ({ kind: 'task', label: t.title, hint: t.projects?.name || 'Task', path: '/tasks', state: { openTask: t.id }, icon: TasksIcon, id: t.id })),
    ...projects.map((p) => ({ kind: 'project', label: p.name, hint: 'Project', path: `/projects/${p.id}`, icon: ProjectsIcon, id: p.id })),
    ...customers.map((c) => ({ kind: 'customer', label: c.name, hint: 'Customer', path: `/customers/${c.id}`, icon: CustomersIcon, id: c.id })),
    ...goals.map((o) => ({ kind: 'goal', label: o.title, hint: 'Goal', path: `/okrs/${o.id}`, icon: GoalsIcon, id: o.id })),
  ];
}

// Names that start with the words come first.
const matchWork = (work, q) => ['customer', 'task', 'project', 'goal'].flatMap((kind) => work
  .filter((item) => item.kind === kind && String(item.label || '').toLowerCase().includes(q))
  .sort((a, b) => b.label.toLowerCase().startsWith(q) - a.label.toLowerCase().startsWith(q))
  .slice(0, WORK_LIMIT));

function Palette({ onClose }) {
  const navigate = useNavigate();
  const who = usePermissions();
  const { activeCompany } = useAuth();
  const has = useFeatures();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState({ users: [], companies: [] });
  const [work, setWork] = useState(null); // null until loaded
  const [selected, setSelected] = useState(0);
  const listRef = useRef(null);

  // Loaded once, when the person starts to type.
  const companyId = activeCompany?.id;
  const typing = Boolean(query.trim());
  const seesCustomers = who.may('CUSTOMERS_SEE');
  useEffect(() => {
    if (!typing || !companyId) return undefined;
    let cancelled = false;
    loadWork(companyId, has, seesCustomers).then((next) => { if (!cancelled) setWork(next); });
    return () => { cancelled = true; };
  }, [typing, companyId, has, seesCustomers]);

  // People and companies are searched on the server, a moment after typing stops.
  useEffect(() => {
    const q = query.trim();
    if (!q) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [users, companies] = await Promise.all([
          API.get(`/users/search?q=${encodeURIComponent(q)}`),
          API.get(`/companies/search?q=${encodeURIComponent(q)}`),
        ]);
        if (!cancelled) setFound({ users: users.data.users || [], companies: companies.data.companies || [] });
      } catch (err) {
        console.error('Search error:', err);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const create = !activeCompany ? [] : [
      who.canCreateTask && { label: 'Create a task', path: '/tasks', state: { create: true }, icon: PlusIcon },
      who.canManageProjects && has('PROJECTS') && { label: 'Create a project', path: '/projects', state: { create: true }, icon: PlusIcon },
      who.canCreateGoals && has('GOALS') && { label: 'Create a goal', path: '/okrs', state: { create: true }, icon: PlusIcon },
    ].filter(Boolean);
    const pages = PAGES.filter((p) => (activeCompany || p.path === '/dashboard' || p.path === '/notifications')
      && has(p.feature) && mayOpen(p, who));
    const commands = [...pages, ...create].filter((c) => c.label.toLowerCase().includes(q));
    if (!q) return commands;
    return [
      ...commands,
      ...matchWork(work || [], q),
      ...found.users.map((u) => ({ label: u.name || u.username, hint: `@${u.username}`, path: `/users/${u.username}`, icon: User })),
      ...found.companies.map((c) => ({ label: c.name, hint: c.industry || 'Company', path: `/companies/${c.id}`, icon: Building2 })),
    ];
  }, [query, found, work, who, activeCompany, has]);

  const index = Math.min(selected, Math.max(items.length - 1, 0));
  const run = (item) => {
    if (!item) return;
    onClose();
    navigate(item.path, item.state ? { state: item.state } : undefined);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter') run(items[index]);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      setSelected(next);
      listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh] animate-fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search or jump to" className="w-full max-w-lg overflow-hidden rounded-3xl bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <SearchIcon className="h-5 w-5 text-fg-3" />
          <input
            autoFocus
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
            onKeyDown={onKeyDown}
            placeholder="Find a task, project, goal or person"
            aria-label="Command"
            className="h-14 w-full border-none bg-transparent text-base !outline-none !shadow-none !ring-0 placeholder:text-fg-3"
          />
        </div>
        <div ref={listRef} className="max-h-80 overflow-y-auto p-1.5 scrollbar-thin" data-lenis-prevent>
          {items.length === 0 && <p className="px-3 py-4 text-sm text-fg-3">{typing && companyId && !work ? 'Searching…' : 'No match.'}</p>}
          {items.map((item, i) => (
            <button
              key={item.id || `${item.label}-${item.path}`}
              type="button"
              onClick={() => run(item)}
              onMouseEnter={() => setSelected(i)}
              className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium ${i === index ? 'bg-surface-2 text-fg' : 'text-fg-2'}`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2"><item.icon className="h-5 w-5" /></span>
              <span className="flex-1 truncate">{item.label}</span>
              {item.hint && <span className="truncate text-xs text-fg-3">{item.hint}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Mounted only while open, so every opening starts clean.
export default function CommandPalette({ isOpen, onClose }) {
  return isOpen ? <Palette onClose={onClose} /> : null;
}
