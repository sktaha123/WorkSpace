import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check } from 'lucide-react';
import API from '../../services/api';
import { errorMessage } from '../../services/okrApi';
import { Spinner } from '../Brand';
import { timeOf } from './homeData';

/** Mark yourself present and get to your leave. `log` is today's attendance record, if any. */
export default function YourDay({ companyId, failed, log, onMarked }) {
  const [marking, setMarking] = useState(false);

  const markPresent = async () => {
    setMarking(true);
    try {
      await API.post(`/companies/${companyId}/attendance/mark-present`);
      toast.success('Marked as present');
      await onMarked();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not mark you present.'));
    } finally {
      setMarking(false);
    }
  };

  return (
    <section className="ws-section px-4 max-lg:order-first max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-3 lg:p-4" aria-labelledby="your-day">
      <h2 id="your-day" className="text-sm font-semibold text-fg max-lg:flex-1">Your day</h2>
      {failed ? <p className="mt-3 text-sm text-fg-3" role="alert">Attendance did not load.</p> : log ? (
        <p className="animate-pop-in flex items-center max-lg:order-last lg:mt-3 gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-medium text-ok">
          <Check className="h-4 w-4" /> Present{log.clock_in ? ` since ${timeOf(log.clock_in)}` : ''}
        </p>
      ) : (
        <button type="button" className="ws-btn-primary justify-center max-lg:order-last lg:mt-3 lg:w-full" onClick={markPresent} disabled={marking}>
          {marking ? <><Spinner className="w-4" /> Saving…</> : 'Mark present'}
        </button>
      )}
      <Link to="/leaves" className="block py-2 text-xs font-medium text-fg-3 hover:text-fg lg:mt-3 lg:py-0">Request leave</Link>
    </section>
  );
}
