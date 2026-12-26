import { lazy, useState } from 'react';

const ready = new Map(); // what each loader brought

/** Fetches a screen ahead of time. */
export const fetchScreen = (load) => load().then((file) => { ready.set(load, file.default); return file; });

/**
 * A screen in its own file. One that is already here is drawn at once: with React's lazy alone even that one shows its
 * loading picture first, and keeps it for a third of a second.
 */
export function screen(load) {
  const Later = lazy(() => fetchScreen(load));
  return function Screen(props) {
    const [Shown] = useState(() => ready.get(load) || Later);
    return <Shown {...props} />;
  };
}
