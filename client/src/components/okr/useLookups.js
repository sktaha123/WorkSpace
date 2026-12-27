import { useCallback, useState } from 'react';
import API from '../../services/api';

/**
 * Members and departments for the form pickers, loaded once on first use (existing endpoints).
 * Only the pickers depend on this; the lists and detail screens do not.
 */
export default function useLookups(companyId) {
  const [lookups, setLookups] = useState({ members: [], departments: [], loaded: false });

  const load = useCallback(async () => {
    if (!companyId || lookups.loaded) return;
    try {
      const [company, departments] = await Promise.all([
        API.get(`/companies/${companyId}`),
        API.get(`/companies/${companyId}/departments`),
      ]);
      const members = (company.data.company?.company_members || [])
        .filter((m) => m.status === 'ACTIVE')
        .map((m) => ({ id: m.user_id, name: m.profiles?.name || m.profiles?.username || 'Member', avatar: m.profiles?.avatar_url, department_id: m.department_id }));
      setLookups({ members, departments: departments.data.departments || [], loaded: true });
    } catch {
      setLookups((prev) => ({ ...prev, loaded: true }));
    }
  }, [companyId, lookups.loaded]);

  return { ...lookups, load };
}
