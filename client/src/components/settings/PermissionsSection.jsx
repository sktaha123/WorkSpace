import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import useFeatures from '../../hooks/useFeatures';
import { LEVEL_NAMES, PERMISSION_GROUPS, levelOf } from '../../utils/permissions';
import { SettingsSection } from './SettingsLayout';

const ALWAYS = [
  'Nobody approves their own work or leave, except the owner.',
  'Nobody decides about someone with the same role or a higher one.',
  'Employees see their own work, and never create tasks.',
  'Private chats stay private, also from the owner.',
  'Only the owner changes this page, hands over the company, downloads its data or closes it.',
];

/** Who may do what (docs/permissions.md). Only the Owner changes it. Each answer is saved at once. */
export default function PermissionsSection({ canChange }) {
  const { activeCompany: company, updateActiveCompany } = useAuth();
  const has = useFeatures();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(null);

  const groups = PERMISSION_GROUPS
    .map((group) => ({ ...group, items: group.items.filter((item) => has(item.feature)) }));
  const changed = PERMISSION_GROUPS.flatMap((g) => g.items).filter((item) => levelOf(company, item.id) !== item.usual);
  // Without departments nobody manages one, so that answer would mean nothing.
  const leads = has('DEPARTMENTS');
  const shown = (level) => (!leads && level === 'LEAD' ? 'MANAGER' : level);

  const save = async (changes, what, done) => {
    setSaving(what);
    try {
      const { data } = await API.patch(`/companies/${company.id}/permissions`, { changes });
      updateActiveCompany((current) => ({ ...current, ...data.company }));
      toast.success(done);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save this. Try again.');
    } finally {
      setSaving(null);
    }
  };

  const reset = async () => {
    if (!(await confirm({
      title: 'Go back to the usual permissions?',
      message: `${changed.length === 1 ? 'One answer' : `${changed.length} answers`} on this page will change back.`,
      confirmLabel: 'Change back',
    }))) return;
    save(Object.fromEntries(changed.map((item) => [item.id, item.usual])), 'ALL', 'Back to the usual permissions');
  };

  return (
    <SettingsSection
      id="permissions" title="Permissions"
      description={canChange ? `Choose who may do what. It changes for everyone at once.${leads ? ' Department managers do these things only for their own people.' : ''}` : 'Only the owner can change this.'}
      footer={canChange && changed.length > 0 && (
        <button type="button" onClick={reset} disabled={Boolean(saving)} className="ws-btn-secondary"><RotateCcw className="h-4 w-4" aria-hidden="true" /> Back to usual</button>
      )}
    >
      {groups.map((group) => (
        <div key={group.title} role="group" aria-label={group.title} className="py-2">
          <h3 className="px-4 pb-1 pt-2 text-xs text-fg-3 sm:px-5">{group.title}</h3>
          {group.items.map((item) => {
            const level = levelOf(company, item.id);
            return (
              <div key={item.id} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5">
                <div className="min-w-0">
                  <label htmlFor={`may-${item.id}`} className="block text-sm font-medium text-fg">{item.name}</label>
                  {(item.text || level !== item.usual) && (
                    <p className="mt-0.5 text-xs text-fg-3">{[item.text, level !== item.usual && `Usually: ${LEVEL_NAMES[shown(item.usual)].toLowerCase()}.`].filter(Boolean).join(' ')}</p>
                  )}
                </div>
                <select
                  id={`may-${item.id}`} value={shown(level)} disabled={!canChange || Boolean(saving)}
                  onChange={(e) => save({ [item.id]: e.target.value }, item.id, 'Saved')}
                  className="ws-input w-full shrink-0 sm:w-72"
                >
                  {item.choices.filter((choice) => leads || choice !== 'LEAD').map((choice) => <option key={choice} value={choice}>{LEVEL_NAMES[choice]}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      ))}
      <div className="px-4 py-4 sm:px-5">
        <h3 className="text-sm font-medium text-fg">Always the same</h3>
        <ul className="mt-2 space-y-1.5 text-sm text-fg-2">
          {ALWAYS.map((rule) => <li key={rule} className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-fg-3" aria-hidden="true" />{rule}</li>)}
        </ul>
      </div>
    </SettingsSection>
  );
}
