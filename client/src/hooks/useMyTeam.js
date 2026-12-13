import { useEffect, useState } from 'react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from './usePermissions';

const NOBODY = new Set();

/** The people a department manager is responsible for. Empty for everyone else. */
export default function useMyTeam() {
  const { user, activeCompany } = useAuth();
  const { leadsDepartment } = usePermissions();
  const [team, setTeam] = useState(NOBODY);

  useEffect(() => {
    if (!leadsDepartment || !activeCompany) { setTeam(NOBODY); return undefined; }
    let cancelled = false;
    API.get(`/companies/${activeCompany.id}/departments`)
      .then((res) => {
        const ids = (res.data.departments || [])
          .filter((department) => department.manager_id === user.id)
          .flatMap((department) => department.members.map((member) => member.user_id))
          .filter((id) => id !== user.id);
        if (!cancelled) setTeam(new Set(ids));
      })
      .catch((err) => console.error('Load team:', err));
    return () => { cancelled = true; };
  }, [leadsDepartment, activeCompany, user?.id]);

  return team;
}
