import { useEffect, useState } from 'react';
import API from '../../services/api';

/**
 * Active members and departments of the company, for choosing people.
 * `people` is null while loading; `failed` is set when the members could not be read.
 */
export default function useWorkspacePeople(companyId, enabled) {
  const [state, setState] = useState({ companyId: null, people: null, departments: [], failed: false });

  useEffect(() => {
    if (!enabled || !companyId) return undefined;
    let cancelled = false;
    Promise.all([
      API.get(`/companies/${companyId}`),
      // Departments only offer a shortcut, so the picker works without them.
      API.get(`/companies/${companyId}/departments`).catch(() => null),
    ]).then(([company, departments]) => {
      if (cancelled) return;
      const people = (company.data.company?.company_members || [])
        .filter((m) => !m.status || m.status === 'ACTIVE')
        .map((m) => ({ id: m.user_id, name: m.profiles?.name || m.profiles?.username || 'Member', avatar: m.profiles?.avatar_url, role: m.role }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setState({ companyId, people, departments: departments?.data.departments || [], failed: false });
    }).catch((err) => {
      console.error('Load people:', err);
      if (!cancelled) setState({ companyId, people: [], departments: [], failed: true });
    });
    return () => { cancelled = true; };
  }, [companyId, enabled]);

  return state.companyId === companyId ? state : { companyId, people: null, departments: [], failed: false };
}
