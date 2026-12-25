import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import API from '../services/api';
import useLoad from '../hooks/useLoad';
import { dayText } from '../utils/days';
import CustomerPage from '../components/receipts/CustomerPage';
import ProofPhoto from '../components/photos/ProofPhoto';

/** What a customer opens to see everything that was done for them on one day (docs/site-diary.md). No account needed. */
export default function DayPage() {
  const { token } = useParams();
  const [search] = useSearchParams();
  const preview = search.get('preview') === '1';
  const [page, setPage] = useState(null);
  const [gone, setGone] = useState(null);
  const load = useCallback(async () => {
    try {
      const { data } = await API.get(`/day-pages/${token}`, { params: preview ? { preview: 1 } : {}, noSaved: true });
      return () => { setPage(data.page); setGone(null); };
    } catch (err) {
      if (err.response?.status !== 404) throw err;
      return () => setGone(err.response.data?.message || 'This page is no longer available.');
    }
  }, [token, preview]);
  const { loading, failed, reload } = useLoad(load);

  useEffect(() => {
    if (!page) return undefined;
    const before = document.title;
    document.title = `Work for ${page.customer}, ${page.company.name}`;
    return () => { document.title = before; };
  }, [page]);

  return (
    <CustomerPage company={page?.company} loading={loading} failed={failed} gone={gone} onRetry={() => reload()}>
      {page && (
        <>
          <h1 className="mt-6 break-words font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em]">{dayText(page.day, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
          <p className="mt-2 text-base text-fg-2">Work for {page.customer}</p>
          {page.message && <p className="mt-4 whitespace-pre-line break-words text-base">{page.message}</p>}
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {page.work.map((w, i) => (
              <li key={i} className="py-5">
                <h2 className="break-words text-lg font-semibold">{w.title}</h2>
                {w.by && <p className="mt-0.5 text-base text-fg-3">Done by {w.by}</p>}
                {w.photos.length > 0 && (
                  <div className={`mt-3 grid gap-3 ${w.photos.length > 1 ? 'grid-cols-2' : ''}`}>
                    {w.photos.map((p) => <a key={p.id} href={p.url} target="_blank" rel="noreferrer" aria-label="Open this photo"><ProofPhoto url={p.url} kind={p.kind} takenAt={p.taken_at} /></a>)}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {preview && <p className="mt-6 text-center text-sm text-fg-3">This is what your customer sees.</p>}
        </>
      )}
    </CustomerPage>
  );
}
