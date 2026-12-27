import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { mayOpen, SECTIONS } from '../utils/sections';
import { FIRST_THINGS, HOME_PLACE, PLACE_GROUPS, SETTINGS_PLACE, YOU_PLACE } from '../utils/places';
import { useIsPhone } from './useIsPhone';
import { usePermissions } from './usePermissions';
import useFeatures from './useFeatures';

/** The places and actions of utils/places.js that this person has. Without a company there is only Home and what is about themselves. */
export default function usePlaces() {
  const { activeCompany } = useAuth();
  const who = usePermissions();
  const has = useFeatures();
  const isPhone = useIsPhone();

  return useMemo(() => {
    const open = (entry) => has(entry.feature) && !(entry.without && has(entry.without)) && (!entry.phone || isPhone)
      && !(entry.unless && who.may(entry.unless)) && mayOpen(entry, who);
    const own = (place) => ({ ...place, actions: place.actions.filter(open) });
    const you = own(YOU_PLACE);
    if (!activeCompany) return { home: HOME_PLACE, groups: [], settings: null, you, all: [HOME_PLACE, you], elsewhere: [], first: [] };

    const groups = PLACE_GROUPS.map((group) => ({ ...group, places: group.places.filter(open).map(own) })).filter((group) => group.places.length);
    // Settings opens at the first of its tabs that this person has.
    const settings = open(SETTINGS_PLACE) ? { ...own(SETTINGS_PLACE), path: SECTIONS.settings.tabs.find((tab) => mayOpen(tab, who)).path } : null;
    const all = [HOME_PLACE, ...groups.flatMap((group) => group.places), settings, you].filter(Boolean);
    const actions = all.flatMap((place) => place.actions);
    return {
      home: HOME_PLACE, groups, settings, you, all,
      elsewhere: actions.filter((action) => action.setting),
      first: who.isOwner ? FIRST_THINGS.map((to) => actions.findLast((action) => action.to === to)).filter(Boolean) : [],
    };
  }, [activeCompany, who, has, isPhone]);
}

/** Whether a place is the one on the screen. */
export const isAt = (place, pathname) => (place.exact ? pathname === place.path
  : [place.path, ...(place.paths || [])].some((path) => pathname === path || pathname.startsWith(`${path}/`)));
