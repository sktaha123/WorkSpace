import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import API from '../services/api';
import useLoad from '../hooks/useLoad';
import { Spinner } from '../components/Brand';
import CustomerPage, { BIG } from '../components/receipts/CustomerPage';
import ThreadCheck from '../components/ui/ThreadCheck';
import { EXAMPLE, exampleReceipt } from '../components/receipts/example';
import ProofPhoto from '../components/photos/ProofPhoto';

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function Answer({ path, preview, example, company, first }) {
  const [answer, setAnswer] = useState(first);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  const send = async (value) => {
    setBusy(true);
    setProblem(null);
    try {
      if (!example) await API.post(path, { answer: value, note });
      setAnswer(value);
    } catch (err) {
      setProblem(err.response?.data?.message || 'This was not sent. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (answer) {
    return (
      <section role="status" className="animate-fade-in py-2 text-center">
        <ThreadCheck className="mx-auto h-12 w-[72px]" />
        <h2 className="mt-3 text-2xl font-medium leading-[1.1] tracking-[-0.04em]">Thank you</h2>
        <p className="mt-1 text-base text-fg-2">{answer === 'GOOD' ? `${company} knows that you are happy.` : `${company} knows, and will get back to you.`}</p>
        {example && <><p className="mt-4 text-base">This was only an example. Nothing was sent.</p><a href="/register" className={`ws-btn-primary mt-5 ${BIG}`}>Start free with your team</a></>}
      </section>
    );
  }
  return (
    <section aria-labelledby="question">
      <h2 id="question" className="text-center text-2xl font-medium leading-[1.1] tracking-[-0.04em]">{writing ? 'What is wrong?' : 'Is everything fine?'}</h2>
      {writing ? (
        <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); send('WRONG'); }}>
          <textarea autoFocus required rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-label="What is wrong?" className="ws-input w-full resize-none !text-base" />
          <button type="submit" disabled={busy || !note.trim()} className={`ws-btn-primary ${BIG}`}>{busy && <Spinner className="w-4" />}Send</button>
          <button type="button" onClick={() => setWriting(false)} className={`ws-btn-secondary ${BIG}`}>Back</button>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <button type="button" disabled={busy || preview} onClick={() => send('GOOD')} className={`ws-btn-primary ${BIG}`}>{busy && <Spinner className="w-4" />}Looks good</button>
          <button type="button" disabled={busy || preview} onClick={() => setWriting(true)} className={`ws-btn-secondary ${BIG}`}>Something is wrong</button>
        </div>
      )}
      {preview && <p className="mt-3 text-center text-sm text-fg-3">This is what your customer sees. Only they can answer.</p>}
      {problem && <p role="alert" className="mt-3 text-center text-sm text-bad">{problem}</p>}
    </section>
  );
}

/** What a customer opens to see finished work and say if it is fine (docs/work-receipts.md). No account needed. */
export default function ReceiptPage() {
  const { token } = useParams();
  const [search] = useSearchParams();
  const preview = search.get('preview') === '1';
  const [receipt, setReceipt] = useState(null);
  const [gone, setGone] = useState(null);
  const example = token === EXAMPLE;
  const path = `/receipts/${token}`;

  const load = useCallback(async () => {
    if (example) return () => setReceipt(exampleReceipt());
    try {
      const { data } = await API.get(path, { params: preview ? { preview: 1 } : {}, noSaved: true });
      return () => { setReceipt(data.receipt); setGone(null); };
    } catch (err) {
      if (err.response?.status !== 404) throw err;
      return () => setGone(err.response.data?.message || 'This page is no longer available.');
    }
  }, [path, preview, example]);
  const { loading, failed, reload } = useLoad(load);

  useEffect(() => {
    if (!receipt) return undefined;
    const before = document.title;
    document.title = `${receipt.title}, ${receipt.company.name}`;
    return () => { document.title = before; };
  }, [receipt]);

  // "After" says something only next to a "Before".
  const hasBefore = receipt?.photos.some((p) => p.kind === 'BEFORE');
  const people = receipt && [['Done by', receipt.done_by], ['Checked by', receipt.checked_by]].filter(([, name]) => name);
  return (
    <CustomerPage company={receipt?.company} loading={loading} failed={failed} gone={gone} onRetry={() => reload()} notice={example && 'Example. A real page shows your company and your photos.'}>
      {receipt && (
        <>
          <h1 className="mt-6 break-words text-4xl font-medium leading-none tracking-[-0.05em]">{receipt.title}</h1>
          <p className="mt-2 text-base text-fg-2">For {receipt.customer}, {day(receipt.date)}</p>
          {receipt.message && <p className="mt-4 whitespace-pre-line break-words text-base">{receipt.message}</p>}

          {receipt.photos.length > 0 && (
            <div className={`mt-6 grid gap-3 ${receipt.photos.length > 1 ? 'grid-cols-2' : ''}`}>
              {receipt.photos.map((p) => (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer" aria-label="Open this photo"><ProofPhoto url={p.url} kind={hasBefore ? p.kind : null} takenAt={p.taken_at} /></a>
              ))}
            </div>
          )}
          {people.length > 0 && (
            <dl className="mt-6 divide-y divide-line border-y border-line text-base">
              {people.map(([label, name]) => <div key={label} className="flex min-h-12 items-center justify-between gap-4"><dt className="text-fg-3">{label}</dt><dd className="min-w-0 break-words text-right">{name}</dd></div>)}
            </dl>
          )}
          <div className="mt-8"><Answer path={path} preview={preview} example={example} company={receipt.company.name} first={receipt.answer} /></div>
        </>
      )}
    </CustomerPage>
  );
}
