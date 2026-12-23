import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from './usePermissions';
import { GoalsIcon, ProjectsIcon, TasksIcon } from '../components/Icons';

/** What this person may create. Each opens that screen's create panel. Empty for employees. */
export default function useCreateItems() {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const { canCreateTask, canManageProjects, canCreateGoals } = usePermissions();
  if (!activeCompany) return [];
  return [
    canCreateTask && { label: 'Task', text: 'One piece of work for one person', path: '/tasks', icon: TasksIcon },
    canManageProjects && { label: 'Project', text: 'A group of tasks with a deadline', path: '/projects', icon: ProjectsIcon },
    canCreateGoals && { label: 'Goal', text: 'What you want to achieve this cycle', path: '/okrs', icon: GoalsIcon },
  ].filter(Boolean).map((item) => ({ ...item, open: () => navigate(item.path, { state: { create: true } }) }));
}
