import { Link } from 'react-router-dom';
import useCountUp from '../hooks/useCountUp';

function Step({ title, text, count, unit, to, alert }) {
  const shown = useCountUp(count);
  return (
    <li>
      <Link to={to} className="group flex h-full flex-col transition-opacity active:opacity-60">
        <span className={`font-display font-medium text-[36px] leading-none tracking-tight tabular-nums lg:text-[42px] ${alert && count > 0 ? 'text-warn' : 'text-fg'}`}>{count === null ? '–' : shown}</span>
        <span className="mt-2 text-[11px] leading-tight text-fg-3 lg:text-xs">{unit}</span>
        <span className="mt-4 hidden text-[13px] font-medium text-fg group-hover:underline group-hover:underline-offset-4 lg:block">{title}</span>
        <span className="mt-0.5 hidden text-xs text-fg-3 lg:block">{text}</span>
      </Link>
    </li>
  );
}

/** How work moves through WorkSphere, with what is waiting at each step. It explains and reports at once. */
export default function WorkLoop({ steps }) {
  return (
    <section aria-label="How work moves" className="border-y border-line py-4 lg:py-6">
      <ol className="ws-stagger grid grid-cols-4 gap-x-3 lg:gap-x-8">
        {steps.map((step) => <Step key={step.title} {...step} />)}
      </ol>
    </section>
  );
}
