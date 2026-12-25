import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { Spinner } from '../Brand';
import { timeOf } from './homeData';
import { tr } from '../../utils/language';

/** Mark yourself present and get to your leave. `log` is today's attendance record, if any. */
export default function YourDay({ companyId, failed, log, onMarked }) {
  const { marking, markPresent } = useMarkPresent(companyId, onMarked);

  return (
    <section className="ws-section p-4" aria-labelledby="your-day">
      <h2 id="your-day" className="text-sm font-semibold text-fg">{tr('Your day')}</h2>
      {failed ? <p className="mt-3 text-sm text-fg-3" role="alert">{tr('Attendance did not load.')}</p> : log ? (
        <p className="animate-pop-in mt-3 flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-medium text-ok">
          <Check className="h-4 w-4" /> {log.clock_in ? tr('Present since {time}', { time: timeOf(log.clock_in) }) : tr('Present')}
        </p>
      ) : (
        <button type="button" className="ws-btn-primary mt-3 w-full justify-center" onClick={markPresent} disabled={marking}>
          {marking ? <><Spinner className="w-4" /> {tr('Saving…')}</> : tr('Mark present')}
        </button>
      )}
      <Link to="/leaves" className="mt-3 block text-xs font-medium text-fg-3 hover:text-fg">{tr('Request leave')}</Link>
    </section>
  );
}
