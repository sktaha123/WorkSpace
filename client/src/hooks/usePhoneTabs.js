import { useAuth } from '../context/AuthContext';
import useCreateItems from './useCreateItems';
import useFeatures from './useFeatures';
import { ChatIcon, GoalsIcon, HomeIcon, MenuIcon, TasksIcon } from '../components/Icons';

const HOME = { path: '/dashboard', label: 'Home', icon: HomeIcon, exact: true };
const TODAY = { ...HOME, label: 'Today' };
const WORK = { path: '/tasks', label: 'My work', icon: TasksIcon };
const GOALS = { path: '/okrs', label: 'Goals', icon: GoalsIcon };
const CHAT = { path: '/chat', label: 'Chat', icon: ChatIcon };
const MENU = { path: '/menu', label: 'Menu', icon: MenuIcon };

/** The phone's tabs for this person. People who only do the work get three, with their names (docs/staff-screen.md). A screen that is not one of them is a level down and gets a back button. */
export default function usePhoneTabs() {
  const { activeCompany } = useAuth();
  const create = useCreateItems();
  const has = useFeatures();
  if (!activeCompany) return { tabs: [HOME, MENU], create };
  return create.length ? { tabs: [HOME, WORK, has('GOALS') ? GOALS : CHAT, MENU], create } : { tabs: [TODAY, CHAT, MENU], create, named: true };
}
