import { useLocation } from 'react-router-dom';
import { sectionFor } from '../utils/sections';
import { usePermissions } from './usePermissions';
import useFeatures from './useFeatures';

/** The tabs above this screen (utils/sections.js), without those the role or the company does not use. None when there would be only one. */
export default function useSectionTabs() {
  const { pathname } = useLocation();
  const { role, isSuperAdmin } = usePermissions();
  const has = useFeatures();
  const tabs = (sectionFor(pathname) || []).filter((tab) => has(tab.feature) && (!tab.roles || isSuperAdmin || tab.roles.includes(role)));
  return tabs.length < 2 ? [] : tabs;
}
