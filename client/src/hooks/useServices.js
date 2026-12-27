import { useEffect, useState } from 'react';
import API from '../services/api';
import { usePermissions } from './usePermissions';

const known = new Map(); // so that a form that opens again has them at once

/** The price list of a company, for forms: empty until it is there, and for whoever may not see prices. */
export default function useServices(companyId) {
  const { mayAll } = usePermissions();
  const sees = mayAll('PRICES_SEE');
  const [services, setServices] = useState(() => known.get(companyId) || []);
  useEffect(() => {
    if (!sees) return undefined;
    let cancelled = false;
    API.get(`/companies/${companyId}/services`).then(({ data }) => {
      known.set(companyId, data.services);
      if (!cancelled) setServices(data.services);
    }).catch((err) => console.error('Price list:', err)); // a task can be made without it
    return () => { cancelled = true; };
  }, [companyId, sees]);
  return { sees, services: sees ? services : [] };
}
