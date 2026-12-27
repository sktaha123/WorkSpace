import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { stagesOf } from '../utils/work';

/** The steps of work of the company that is open. */
export default function useStages() {
  const { activeCompany } = useAuth();
  return useMemo(() => stagesOf(activeCompany), [activeCompany]);
}
