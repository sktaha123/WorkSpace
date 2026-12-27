import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import useLoad from '../../hooks/useLoad';
import { Spinner } from '../Brand';
import LoadFailed from '../LoadFailed';
import { SkeletonBody } from '../SkeletonLoader';
import { SettingsSection } from '../settings/SettingsLayout';

const count = (list, one) => list?.length > 0 && `${list.length} ${one}${list.length === 1 ? '' : 's'}`;
const inside = ({ goals, checklists, services, stages, taskFields }) => [count(goals, 'goal'), count(checklists, 'checklist'), count(services, 'price'), stages && 'work steps', count(taskFields, 'detail')].filter(Boolean).join(', ');

/** The owner's own ready-made starts, for each of their companies (docs/business-templates.md). */
export default function TemplateSection() {
  const { activeCompany } = useAuth();
  const confirm = useConfirm();
  const path = `/companies/${activeCompany.id}/templates`;
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await API.get(path);
    return () => setTemplates(data.templates);
  }, [path]);
  const { loading, failed, reload } = useLoad(load);

  const store = async (replace = false) => {
    setBusy(true);
    try {
      await API.post(path, { name, replace });
      toast.success('Template saved');
      setName('');
      reload({ quiet: true });
    } catch (err) {
      const answer = err.response?.data;
      if (answer?.code === 'EXISTS' && !replace) {
        setBusy(false);
        if (await confirm({ title: 'Replace the old one?', message: `${answer.message} It will hold how this company works now.`, confirmLabel: 'Replace' })) await store(true);
        return;
      }
      toast.error(answer?.message || 'Could not save the template. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (template) => {
    if (!(await confirm({ title: `Delete ${template.name}?`, message: 'Companies that started with it keep everything.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await API.delete(`${path}/${template.id}`);
      toast.success('Template deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete it. Try again.');
    }
    reload({ quiet: true });
  };

  return (
    <SettingsSection id="template" title="Your templates" description="Save how this company works and start another one the same way. It holds the goals that repeat, checklists, prices, steps and details. People, customers, tasks and pay are never in it.">
      <form onSubmit={(e) => { e.preventDefault(); store(); }} className="space-y-3 px-4 py-4 sm:px-5">
        <div className="space-y-1.5">
          <label htmlFor="template-name" className="block text-xs font-medium text-fg-2">Name of the template</label>
          <input id="template-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="My salon" autoComplete="off" className="ws-input" />
        </div>
        <button type="submit" disabled={busy || !name.trim()} className="ws-btn-primary max-lg:min-h-12 max-lg:w-full">{busy && <Spinner className="w-4" />}Save as a template</button>
      </form>
      {failed ? <LoadFailed onRetry={reload} /> : loading ? <div className="p-4"><SkeletonBody rows={2} /></div> : templates.length > 0 && (
        <ul aria-label="Your templates" className="divide-y divide-line">
          {templates.map((t) => (
            <li key={t.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5 sm:px-5">
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium text-fg">{t.name}</span><span className="block text-xs text-fg-3">{inside(t.content)}</span></span>
              <button type="button" onClick={() => remove(t)} aria-label={`Delete ${t.name}`} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-fg-3 hover:text-bad"><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="px-4 py-4 text-sm text-fg-3 sm:px-5">A new company offers them when it starts. For this one, open <Link to="/setup/ready" className="font-medium text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg">the ready-made start</Link>.</p>
    </SettingsSection>
  );
}
