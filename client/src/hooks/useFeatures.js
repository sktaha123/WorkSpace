import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { hasFeature } from '../utils/levels';

/** Returns has(feature): whether this company uses 'PROJECTS', 'DEPARTMENTS', 'GOALS' or 'REPORTS'. Without a name it is always true. */
export default function useFeatures() {
  const { activeCompany } = useAuth();
  return useCallback((feature) => !feature || hasFeature(activeCompany, feature), [activeCompany]);
}
