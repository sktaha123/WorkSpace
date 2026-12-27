import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Opens what a link asked for: <Link to="/customers" state={{ create: true }}>, or state={{ open: 'group' }}.
 * `can` is { create: fn, group: fn }, without what this person may not do. `ready`: the page has loaded.
 */
export default function useAsked(can, ready = true) {
  const { state, pathname, search } = useLocation();
  const navigate = useNavigate();
  const asked = state?.create ? 'create' : state?.open;
  useEffect(() => {
    if (!asked || !ready) return;
    if (can[asked]) can[asked]();
    navigate(pathname + search, { replace: true, state: null }); // coming back must not open it again
  }, [asked, ready]); // eslint-disable-line react-hooks/exhaustive-deps
}
