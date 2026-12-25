import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { Spinner } from '../Brand';
import { timeOf } from './homeData';

/** Mark yourself present and get to your leave. `log` is today's attendance record, if any. `closed`: see closedDays. */
export default function YourDay({ companyId, failed, log, closed, onMarked }) {
  const { marking, markPresent } = useMarkPresent(companyId, onMarked);

  return (
    <section className="ws-section p-4" aria-labelledby="your-day">
      <h2 id="your-day" className="text-sm font-semibold text-fg">Your day</h2>
      {failed ? <p className="mt-3 text-sm text-fg-3" role="alert">Attendance did not load.</p> : log ? (
        <p className="animate-pop-in mt-3 flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-medium text-ok">
          <Check className="h-4 w-4" /> Present{log.clock_in ? ` since ${timeOf(log.clock_in)}` : ''}
        </p>
      ) : closed?.today ? (
        <>
          <p className="mt-3 break-words text-sm text-fg-2">Closed today: {closed.today}</p>
          <button type="button" className="ws-btn-secondary mt-3 w-full justify-center" onClick={markPresent} disabled={marking}>
            {marking ? <><Spinner className="w-4" /> Saving…</> : 'I am working'}
          </button>
        </>
      ) : (
        <button type="button" className="ws-btn-primary mt-3 w-full justify-center" onClick={markPresent} disabled={marking}>
          {marking ? <><Spinner className="w-4" /> Saving…</> : 'Mark present'}
        </button>
      )}
      {closed?.tomorrow && <p className="mt-3 break-words text-sm text-fg-3">Closed tomorrow: {closed.tomorrow}</p>}
      <Link to="/leaves" className="mt-3 block text-xs font-medium text-fg-3 hover:text-fg">Request leave</Link>
    </section>
  );
}
