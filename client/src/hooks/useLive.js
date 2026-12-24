import { useEffect, useRef } from 'react';

const EVENT = 'ws:live';
const EVERYTHING = '*';

/** Says that `area` of the active company changed. Without an area: anything may have. */
export const announceChange = (area = EVERYTHING) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { area } }));

/**
 * Runs `refetch` shortly after one of `areas` changed, whoever changed it (LiveProvider listens to the server).
 * Areas are the server's: tasks, projects, okrs, departments, attendance, company, notifications. This app adds 'chat': messages
 * arrived or were read.
 * Changes that arrive together cause one refetch.
 */
export default function useLive(refetch, areas) {
  const latest = useRef(refetch);
  useEffect(() => { latest.current = refetch; });
  const key = areas.join();

  useEffect(() => {
    const wanted = key.split(',');
    let timer = null;
    const onChange = ({ detail }) => {
      if (detail.area !== EVERYTHING && !wanted.includes(detail.area)) return;
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 300);
    };
    window.addEventListener(EVENT, onChange);
    return () => { clearTimeout(timer); window.removeEventListener(EVENT, onChange); };
  }, [key]);
}
