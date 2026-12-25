import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import API from '../services/api';
import useLoad from '../hooks/useLoad';
import { Logo, Mark, Spinner } from '../components/Brand';
import ThreadCheck from '../components/ui/ThreadCheck';
import { EXAMPLE, exampleReceipt } from '../components/receipts/example';
import ProofPhoto from '../components/photos/ProofPhoto';

const BIG = 'min-h-[54px] w-full !text-base';
const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function Note({ title, children }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <h1 className="font-display text-2xl font-medium">{title}</h1>
      <div className="mt-2 max-w-xs text-base text-fg-2">{children}</div>
    </div>
  );
}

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
        <h2 className="mt-3 font-display text-2xl font-medium">Thank you</h2>
        <p className="mt-1 text-base text-fg-2">{answer === 'GOOD' ? `${company} knows that you are happy.` : `${company} knows, and will get back to you.`}</p>
        {example && <><p className="mt-4 text-base">This was only an example. Nothing was sent.</p><a href="/register" className={`ws-btn-primary mt-5 ${BIG}`}>Start free with your team</a></>}
      </section>
    );
  }
  return (
    <section aria-labelledby="question">
      <h2 id="question" className="text-center font-display text-2xl font-medium">{writing ? 'What is wrong?' : 'Is everything fine?'}</h2>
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

  const people = receipt && [['Done by', receipt.done_by], ['Checked by', receipt.checked_by]].filter(([, name]) => name);
  return (
    // White for everyone: it is the company's page, not our app. The page root never scrolls, so this does.
    <div className="ws-light fixed inset-0 overflow-y-auto bg-white text-fg">
      <main className="mx-auto w-full max-w-lg px-5 pb-10 pt-6" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        {loading ? (
          <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center text-base text-fg-2" role="status"><Spinner className="w-8" />Opening your page. This can take half a minute.</div>
        ) : failed ? (
          <Note title="This page did not open">Check your connection.<button type="button" onClick={() => reload()} className={`ws-btn-primary mt-5 ${BIG}`}>Try again</button></Note>
        ) : gone ? <Note title="Nothing to see here">{gone}</Note> : (
          <div className="ws-enter">
            {example && <p className="mb-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg-2">Example. A real page shows your company and your photos.</p>}
            <header className="flex items-center gap-3 border-b border-line pb-4">
              {receipt.company.logo && <img src={receipt.company.logo} alt="" className="h-10 w-10 rounded-lg object-cover" />}
              <p className="min-w-0 break-words text-lg font-semibold">{receipt.company.name}</p>
            </header>
            <h1 className="mt-6 break-words font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em]">{receipt.title}</h1>
            <p className="mt-2 text-base text-fg-2">For {receipt.customer}, {day(receipt.date)}</p>
            {receipt.message && <p className="mt-4 whitespace-pre-line break-words text-base">{receipt.message}</p>}

            {receipt.photos.length > 0 && (
              <div className={`mt-6 grid gap-3 ${receipt.photos.length > 1 ? 'grid-cols-2' : ''}`}>
                {receipt.photos.map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer" aria-label="Open this photo"><ProofPhoto url={p.url} kind={p.kind} takenAt={p.taken_at} /></a>
                ))}
              </div>
            )}
            {people.length > 0 && (
              <dl className="mt-6 divide-y divide-line border-y border-line text-base">
                {people.map(([label, name]) => <div key={label} className="flex min-h-12 items-center justify-between gap-4"><dt className="text-fg-3">{label}</dt><dd className="min-w-0 break-words text-right">{name}</dd></div>)}
              </dl>
            )}
            <div className="mt-8"><Answer path={path} preview={preview} example={example} company={receipt.company.name} first={receipt.answer} /></div>
          </div>
        )}
        <footer className="mt-10 text-center text-sm text-fg-3">
          <a href="/" className="mx-auto flex min-h-11 w-fit items-center gap-2"><Mark className="w-6" />Made with <Logo className="h-3.5" /></a>
          <a href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Privacy</a>
        </footer>
      </main>
    </div>
  );
}
