import { useLocation } from 'react-router-dom';
import { mayOpen, sectionFor } from '../utils/sections';
import { usePermissions } from './usePermissions';
import useFeatures from './useFeatures';

/** { title, tabs } of the section this screen is in (utils/sections.js), without the tabs the role or the company does not use. Null when there would be only one. */
export default function useSection() {
  const { pathname } = useLocation();
  const who = usePermissions();
  const has = useFeatures();
  const section = sectionFor(pathname);
  const tabs = (section?.tabs || []).filter((tab) => has(tab.feature) && mayOpen(tab, who));
  return tabs.length < 2 ? null : { title: section.title, tabs };
}
