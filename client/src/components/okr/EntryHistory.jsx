import { useCallback, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useConfirm } from '../../context/confirmStore';
import useLoad from '../../hooks/useLoad';
import { okrApi, errorMessage } from '../../services/okrApi';
import { formatDate, formatValue } from '../../utils/okr';
import LoadFailed from '../LoadFailed';
import { Spinner } from '../Brand';
import Avatar from '../ui/Avatar';

const FIRST = 10;
const AREAS = ['okrs'];

/** Every amount that was added, newest first. Whoever does not run the goal sees their own. */
export default function EntryHistory({ companyId, keyResult, onChanged }) {
  const confirm = useConfirm();
  const [entries, setEntries] = useState(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => {
    const { entries: list } = await okrApi.listEntries(companyId, keyResult.id);
    return () => setEntries(list);
  }, [companyId, keyResult.id]);
  const { failed, reload } = useLoad(load, AREAS);

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!entries) return <p role="status" className="flex items-center gap-2 px-4 py-4 text-xs text-fg-3 sm:px-5"><Spinner className="w-4" /> Loading…</p>;
  if (entries.length === 0) return <p className="px-4 py-6 text-sm text-fg-3 sm:px-5">Nothing was added yet.</p>;

  const remove = async (entry) => {
    if (!(await confirm({ title: `Take back ${formatValue(keyResult, entry.amount)}?`, message: 'It no longer counts for this goal.', confirmLabel: 'Take back', tone: 'danger' }))) return;
    try { await okrApi.deleteEntry(companyId, entry.id); await Promise.all([reload(), onChanged()]); }
    catch (err) { toast.error(errorMessage(err, 'Could not take this back.')); }
  };

  return (
    <>
      <ul className="divide-y divide-line">
        {(all ? entries : entries.slice(0, FIRST)).map((e) => (
          <li key={e.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5">
            <Avatar name={e.person?.name || '?'} src={e.person?.avatar_url} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg">{e.person?.name || 'The company'}</span>
              <span className="block truncate text-xs text-fg-3">{[formatDate(e.day), e.note].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="shrink-0 text-sm font-medium text-fg">{formatValue(keyResult, e.amount)}</span>
            {e.can_delete && <button type="button" onClick={() => remove(e)} aria-label={`Take back ${formatValue(keyResult, e.amount)}`} className="-mr-3 grid h-11 w-11 shrink-0 place-items-center text-fg-3 hover:text-fg"><X className="h-4 w-4" aria-hidden="true" /></button>}
          </li>
        ))}
      </ul>
      {entries.length > FIRST && <button type="button" onClick={() => setAll(!all)} className="min-h-11 w-full border-t border-line px-4 text-left text-xs font-medium text-fg-2 hover:text-fg sm:px-5">{all ? 'Show fewer' : `Show all ${entries.length}`}</button>}
    </>
  );
}
