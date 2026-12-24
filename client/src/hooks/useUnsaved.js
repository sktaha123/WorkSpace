import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import { useConfirm } from '../context/confirmStore';

export const LEAVE = {
  title: 'Leave without saving?',
  message: 'What you changed here will be lost.',
  confirmLabel: 'Leave',
  cancelLabel: 'Keep editing',
  tone: 'danger',
};

// One form page is open at a time. `released` lets the person go after they agreed to lose their changes.
let unsaved = false;
let released = false;
export const hasUnsaved = () => unsaved && !released;
export const releaseUnsaved = () => { released = true; };

/** Asks before a page with unsaved changes is left: by a link, the back button, or closing the tab. */
export default function useUnsaved(changed) {
  const confirm = useConfirm();
  const blocker = useBlocker(({ currentLocation, nextLocation }) => changed && !released && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    unsaved = changed;
    released = false;
    if (!changed) return undefined;
    const onUnload = (e) => { if (!released) e.preventDefault(); };
    window.addEventListener('beforeunload', onUnload);
    return () => { unsaved = false; window.removeEventListener('beforeunload', onUnload); };
  }, [changed]);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm(LEAVE).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps
}
