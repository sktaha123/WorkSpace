import { Link } from 'react-router-dom';
import useCountUp from '../../hooks/useCountUp';

const TONES = { default: 'text-fg', ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', accent: 'text-accent-text' };

/** One number with its name. Pass `to` to make it open the screen behind the number. */
export default function Stat({ label, value, suffix = '', sub, icon: Icon, tone = 'default', to }) {
  const shown = useCountUp(value);
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-fg-3">{label}</span>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-fg-3" />}
      </span>
      <span className={`mt-2 block font-display font-medium text-3xl !leading-none tracking-tight tabular-nums ${TONES[tone]}`}>
        {value === null || value === undefined ? '–' : <>{shown.toLocaleString()}{suffix}</>}
      </span>
      {sub && <span className="mt-2 block truncate text-xs text-fg-3">{sub}</span>}
    </>
  );

  if (to) return <Link to={to} className="block transition-opacity hover:opacity-75">{body}</Link>;
  return <div>{body}</div>;
}

export function StatRow({ children }) {
  return <div className="ws-stagger ws-group max-lg:px-4 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-5 xl:grid-cols-4">{children}</div>;
}
