import { useEffect, useState } from 'react';
import API from '../../services/api';
import { dayCount, leaveName } from '../../utils/leave';

/** Under the dates in the form: how many days that takes, and whether the person has them. Too many is allowed. */
export default function LeavePreview({ companyId, leaveType, startDate, endDate }) {
  const ready = Boolean(startDate && endDate && startDate <= endDate);
  const asked = `${leaveType} ${startDate} ${endDate}`;
  const [answer, setAnswer] = useState(null);

  useEffect(() => {
    if (!ready) return undefined;
    let old = false;
    API.get(`/companies/${companyId}/attendance/leaves/preview`, { params: { leaveType, startDate, endDate }, noSaved: true })
      .then(({ data }) => { if (!old) setAnswer({ asked, ...data }); })
      .catch((err) => console.error('Could not count the days:', err)); // the request can be sent without it
    return () => { old = true; };
  }, [ready, asked, companyId, leaveType, startDate, endDate]);

  const current = ready && answer?.asked === asked ? answer : null;
  const { days, balance, closed } = current || {};
  const name = leaveName(leaveType).toLowerCase();
  return (
    <div role="status" className="min-h-[2.5rem] text-sm">
      {current && days === 0 && <p className="text-fg-2">{closed?.length ? `The company is closed then (${closed.join(', ')}), so it uses no leave.` : 'That is a day off already, so it uses no leave.'}</p>}
      {current && days > 0 && <p className="text-fg-2">{dayCount(days)}{closed?.length > 0 && `, without ${closed.join(' and ')}`}{balance && `. You have ${balance.left} of ${balance.limit} ${name} days left`}.</p>}
      {balance?.over > 0 && <p className="mt-0.5 text-warn">{dayCount(balance.over)} too many. You can still send it, and your manager decides.</p>}
    </div>
  );
}
