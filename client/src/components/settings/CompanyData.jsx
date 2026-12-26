import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { saveFile } from '../../utils/saveFile';
import { Spinner } from '../Brand';

/** One Excel file with the company's tasks, people, attendance, leave and goals. For its owner (docs/close-company.md). */
export default function CompanyData({ company }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const [{ data }, { toXlsx }] = await Promise.all([API.get(`/companies/${company.id}/export`), import('../../utils/xlsx')]);
      const day = new Date().toLocaleDateString('en-CA');
      saveFile(`${company.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Company'} ${day}.xlsx`, toXlsx(data.sheets));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not download the data. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return <button type="button" onClick={download} disabled={busy} className="ws-btn-secondary w-fit">{busy ? <><Spinner className="w-4" /> Collecting…</> : 'Download as Excel'}</button>;
}
