import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/confirmStore';
import { LEAVE, hasUnsaved, releaseUnsaved } from './useUnsaved';

// What a screen that belongs to one company turns into after switching to another.
const landing = (pathname) => {
  const [, root, id] = pathname.split('/');
  if (['projects', 'okrs'].includes(root) && id) return `/${root}`;
  if (['menu', 'companies'].includes(root)) return '/dashboard';
  return null;
};

/** Switches company and leaves a screen that makes no sense in the new one. MainLayout then reloads the screen.
    Resolves to false when the person chose to stay with unsaved changes. */
export default function useSwitchCompany() {
  const { activeCompany, switchCompany } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return async (company) => {
    if (!company || company.id === activeCompany?.id) return true;
    if (hasUnsaved()) {
      if (!(await confirm(LEAVE))) return false;
      releaseUnsaved();
    }
    switchCompany(company);
    const path = landing(pathname);
    if (path) navigate(path, { replace: true });
    return true;
  };
}
