import { useSearchParams } from 'react-router-dom';
import { useIsWide } from './useIsWide';

/**
 * What is open beside a list (components/ui/SidePanel.jsx), kept in the address (?name=): a reload or a shared link
 * opens the same thing. Returns { id, open, close, onLink }. `onLink(id)` makes an ordinary link to the full page
 * open beside the list where there is room; a new tab still gets the full page.
 */
export default function useBeside(name) {
  const wide = useIsWide();
  const [params, setParams] = useSearchParams();
  const put = (id) => {
    const next = new URLSearchParams(params);
    next.delete('show'); // which part of the last one was open
    if (id) next.set(name, id); else next.delete(name);
    setParams(next, { replace: true });
  };
  return {
    wide,
    id: params.get(name),
    open: put,
    close: () => put(null),
    onLink: (id) => (e) => {
      if (!wide || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      put(id);
    },
  };
}
