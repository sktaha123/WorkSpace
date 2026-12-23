import { useSyncExternalStore } from 'react';

// Below this width the app uses its phone layout: tab bar, bottom sheets, no sidebar. Same as Tailwind's `lg`.
const query = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 1023.98px)');

const subscribe = (onChange) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useIsPhone = () => useSyncExternalStore(subscribe, () => query.matches);
