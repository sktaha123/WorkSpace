import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { ago } from '../../utils/ago';
import ThreadCheck from '../ui/ThreadCheck';

/** What customers said about finished work: first who needs someone, then who was happy this week. */
export default function CustomerAnswers({ companyId, answers, onChanged }) {
  const [busy, setBusy] = useState(null);
  const { wrong, good } = answers || { wrong: [], good: [] };
  if (!wrong.length && !good.length) return null;

  const settle = async (receipt, giveBack) => {
    setBusy(receipt.id);
    try {
      await API.post(`/companies/${companyId}/tasks/${receipt.task_id}/receipt/settle`, { giveBack });
      toast.success(giveBack ? `Given back${receipt.person ? ` to ${receipt.person.split(' ')[0]}` : ''}` : 'Marked as solved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save that. Please try again.');
    }
    await onChanged();
    setBusy(null);
  };
  const names = [...new Set(good.map((r) => r.customer))];

  return (
    <div className="space-y-4">
      {wrong.length > 0 && (
        <section className="ws-section" aria-labelledby="customers">
          <h2 id="customers" className="border-b border-line px-4 pb-3 text-sm font-semibold text-fg sm:px-5">{wrong.length === 1 ? 'A customer needs you' : `${wrong.length} customers need you`}</h2>
          <ul className="divide-y divide-line">
            {wrong.map((r) => (
              <li key={r.id} className="px-4 py-4 sm:px-5">
                <p className="text-sm font-medium text-fg">{r.customer}</p>
                <p className="mt-0.5 text-xs text-fg-3">{r.title}, {ago(r.answered_at)}</p>
                <p className="mt-1.5 break-words text-sm text-bad">&ldquo;{r.answer_note}&rdquo;</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={busy === r.id} onClick={() => settle(r, false)} className="ws-btn-secondary max-lg:flex-1">It is solved</button>
                  <button type="button" disabled={busy === r.id} onClick={() => settle(r, true)} className="ws-btn-primary min-w-0 max-lg:flex-1"><span className="truncate">{r.person ? `Give to ${r.person.split(' ')[0]}` : 'Open the task again'}</span></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {good.length > 0 && (
        <p className="flex items-center gap-3 px-4 text-sm text-fg sm:px-5 max-lg:px-0">
          <ThreadCheck className="h-6 w-9" />
          <span className="min-w-0"><span className="font-medium">{good.length === 1 ? 'A happy customer' : `${good.length} happy customers`} this week</span><span className="block truncate text-xs text-fg-3">{names.slice(0, 3).join(', ')}{names.length > 3 ? ` and ${names.length - 3} more` : ''}</span></span>
        </p>
      )}
    </div>
  );
}
