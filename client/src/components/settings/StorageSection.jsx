import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import LoadFailed from '../LoadFailed';
import { Spinner } from '../Brand';
import { useConfirm } from '../../context/confirmStore';
import { fileSize } from '../../utils/files';
import { SettingsRow, SettingsSection } from './SettingsLayout';

/** How much of the company's file space is used, and a way to free some. For Owners and Admins. */
export default function StorageSection({ companyId }) {
  const confirm = useConfirm();
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);
  const load = useCallback(async () => {
    const res = await API.get(`/companies/${companyId}/storage`);
    return () => setData(res.data.storage);
  }, [companyId]);
  const { failed, reload } = useLoad(load, ['company']);

  const share = data ? Math.min(100, Math.round((data.used / data.limit) * 100)) || 0 : 0;
  const tone = share >= 95 ? 'bg-bad' : share >= 80 ? 'bg-warn' : 'bg-accent';
  const old = data?.old.find((o) => o.days === days)?.bytes || 0;

  const clear = async () => {
    if (!(await confirm({
      title: 'Remove old chat files?',
      message: `Photos and files sent in chat more than ${days} days ago are deleted for everyone in the company. The messages stay. This cannot be undone.`,
      confirmLabel: 'Remove',
      tone: 'danger',
    }))) return;
    setBusy(true);
    try {
      const res = await API.post(`/companies/${companyId}/storage/clear-chat`, { days });
      toast.success(`${res.data.removed} ${res.data.removed === 1 ? 'file' : 'files'} removed`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove the files. Try again.');
    } finally {
      setBusy(false);
      reload();
    }
  };

  return (
    <SettingsSection id="storage" title="File space" description="Photos and files in chat and on tasks. Files are never removed by themselves.">
      {!data ? (failed ? <LoadFailed onRetry={reload} /> : <div className="px-5 py-4"><span className="skeleton-shimmer block h-10 max-w-md" /></div>) : (
        <>
          <SettingsRow label="Used" description={`${data.plan} plan`}>
            <div className="max-w-md">
              <p className="text-sm text-fg">{fileSize(data.used)} of {fileSize(data.limit)}</p>
              <div role="progressbar" aria-label="File space used" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className={`h-full rounded-full ${tone}`} style={{ width: `${data.used ? Math.max(1, share) : 0}%` }} />
              </div>
              {share >= 80 && <p className="mt-2 text-xs text-fg-3">When it is full, new files cannot be added. Text messages still work.</p>}
            </div>
          </SettingsRow>
          <SettingsRow label="Free up space" description={`Chat files take ${fileSize(data.chat)}.`} htmlFor="storage-days">
            <div className="flex max-w-md flex-wrap items-center gap-2">
              <select id="storage-days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="ws-input w-auto flex-1">
                {data.old.map((o) => <option key={o.days} value={o.days}>Older than {o.days} days ({fileSize(o.bytes)})</option>)}
              </select>
              <button type="button" onClick={clear} disabled={busy || !old} className="ws-btn-secondary">{busy ? <Spinner className="w-4" /> : 'Remove'}</button>
            </div>
          </SettingsRow>
        </>
      )}
    </SettingsSection>
  );
}
