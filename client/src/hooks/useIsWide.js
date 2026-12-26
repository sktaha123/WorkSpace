import { useSyncExternalStore } from 'react';

// From this width a list keeps its place and what is opened from it stands beside it. Same as Tailwind's `xl`.
const query = typeof window === 'undefined' ? null : window.matchMedia('(min-width: 1280px)');

const subscribe = (onChange) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useIsWide = () => useSyncExternalStore(subscribe, () => query.matches);
