import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useConfirm } from '../../context/confirmStore';
import { ago } from '../../utils/ago';
import SendReceipt from './SendReceipt';
import { receiptUrl } from './receiptUrl';

const stand = (r) => {
  if (r.answer === 'GOOD') return { text: 'They are happy', tone: 'text-ok', at: r.answered_at };
  if (r.answer === 'WRONG') return { text: r.settled_at ? 'Something was wrong. It is dealt with' : 'They say something is wrong', tone: r.settled_at ? 'text-fg-2' : 'text-bad', at: r.answered_at };
  if (r.opened_at) return { text: 'Opened, no answer yet', tone: 'text-fg-2', at: r.opened_at };
  return { text: 'Not opened yet', tone: 'text-fg-2', at: r.created_at };
};

/** In the panel of a finished task: send it to the customer, or how that stands. */
export default function TaskReceipt({ company, task }) {
  const confirm = useConfirm();
  const [receipt, setReceipt] = useState(null);
  const [sending, setSending] = useState(false);
  const path = `/companies/${company.id}/tasks/${task.id}/receipt`;
  const load = useCallback(async () => {
    const { data } = await API.get(path);
    return () => setReceipt(data.receipt);
  }, [path]);
  const { loading, failed, reload } = useLoad(load, ['tasks']);

  const turnOff = async () => {
    if (!(await confirm({ title: 'Turn off this page?', message: `${receipt.customer} can no longer open it.`, confirmLabel: 'Turn off', tone: 'danger' }))) return;
    try {
      await API.delete(path);
      setReceipt(null);
      toast.success('The page is off');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not turn off the page.');
    }
  };
  const now = receipt && stand(receipt);

  return (
    <section aria-labelledby="task-customer">
      <h4 id="task-customer" className="text-sm font-medium text-fg">Customer</h4>
      {loading ? <div className="skeleton-shimmer mt-2 h-12 w-full" aria-label="Loading" /> : failed ? (
        <button type="button" onClick={() => reload()} className="ws-btn-secondary mt-2 w-full">This did not load. Try again</button>
      ) : !receipt ? (
        <>
          <p className="mt-1 text-sm text-fg-3">Show them the finished work, and let them say if it is fine.</p>
          <button type="button" onClick={() => setSending(true)} className="ws-btn-secondary mt-3">Send to customer</button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-fg-2">{receipt.customer}</p>
          <p className={`text-sm ${now.tone}`}>{now.text}, {ago(now.at)}</p>
          {receipt.answer_note && <p className="mt-1 break-words text-sm text-fg-2">&ldquo;{receipt.answer_note}&rdquo;</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`${receiptUrl(receipt)}?preview=1`} target="_blank" rel="noreferrer" className="ws-btn-secondary">See the page</a>
            <button type="button" onClick={() => setSending(true)} className="ws-btn-secondary">Send a new one</button>
            <button type="button" onClick={turnOff} className="ws-btn-secondary">Turn off</button>
          </div>
        </>
      )}
      {sending && <SendReceipt company={company} task={task} onMade={() => reload({ quiet: true })} onClose={() => setSending(false)} />}
    </section>
  );
}
