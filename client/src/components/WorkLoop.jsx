import { Link } from 'react-router-dom';
import useCountUp from '../hooks/useCountUp';

function Step({ number, title, text, count, unit, to, alert }) {
  const shown = useCountUp(count);
  return (
    <li className="bg-surface">
      <Link to={to} className="group flex h-full flex-col p-4 transition-colors hover:bg-surface-2 sm:p-5">
        <span className="flex items-center gap-2 text-[13px] font-medium text-fg">
          <span className="flex h-5 w-5 items-center justify-center rounded-md border border-line-strong font-mono text-[11px] text-fg-3 transition-colors group-hover:border-accent group-hover:text-accent-text">{number}</span>
          {title}
        </span>
        <span className="mt-1.5 text-xs text-fg-3">{text}</span>
        <span className="mt-auto flex items-baseline gap-2 pt-4">
          <span className={`text-2xl font-semibold tabular-nums ${alert && count > 0 ? 'text-warn' : 'text-fg'}`}>{count === null ? '–' : shown}</span>
          <span className="text-xs text-fg-3">{unit}</span>
        </span>
      </Link>
    </li>
  );
}

/** How work moves through WorkSphere, with what is waiting at each step. It explains and reports at once. */
export default function WorkLoop({ steps }) {
  return (
    <section aria-label="How work moves" className="overflow-hidden rounded-xl border border-line">
      <ol className="ws-stagger grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        {steps.map((step, i) => <Step key={step.title} number={i + 1} {...step} />)}
      </ol>
    </section>
  );
}
