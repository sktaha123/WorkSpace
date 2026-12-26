import { useSearchParams } from 'react-router-dom';

/**
 * Which part of a page is open, kept in the address (?show=): coming back from a link opens the same part.
 * `views` is [{ value, label, count }]. Returns [the open one, how to open another].
 */
export default function useView(views, usual = views[0]?.value) {
  const [params, setParams] = useSearchParams();
  const known = (value) => views.some((view) => view.value === value);
  const asked = params.get('show');
  const view = known(asked) ? asked : known(usual) ? usual : views[0]?.value;
  const open = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set('show', value); else next.delete('show');
    setParams(next, { replace: true });
  };
  return [view, open];
}
