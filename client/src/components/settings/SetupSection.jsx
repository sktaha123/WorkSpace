import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import useSetup from '../../hooks/useSetup';
import { BUSINESSES, FEATURES, LEVELS, WORKPLACES } from '../../utils/levels';
import ChoiceList from '../ui/ChoiceList';
import SwitchRow from '../phone/SwitchRow';
import { SettingsRow, SettingsSection } from './SettingsLayout';

/** How much of Goalstrand the company uses. Only the Owner changes it, because it changes everyone's screens. Saved at once. */
export default function SetupSection({ canChange }) {
  const { activeCompany: company } = useAuth();
  const confirm = useConfirm();
  const { save, saving } = useSetup();
  const level = company.level || 'TEAM';
  const extras = company.extra_features || [];

  const choose = async (next) => {
    if (next === level) return;
    if (next === 'SIMPLE' && !(await confirm({
      title: 'Change to Simple?',
      message: 'Projects, departments, goals and reports leave the menu for everyone. Nothing is deleted, and you can change back at any time.',
      confirmLabel: 'Change to Simple',
    }))) return;
    save({ level: next }, `You now use ${LEVELS.find((l) => l.id === next).name}`);
  };
  const toggle = ({ id, name }) => {
    const on = extras.includes(id);
    save({ extraFeatures: on ? extras.filter((f) => f !== id) : [...extras, id] }, `${name} turned ${on ? 'off' : 'on'}`);
  };

  return (
    <SettingsSection id="setup" title="How you use Goalstrand" description={canChange ? 'This changes the screens of everyone in the company. Changing it never deletes anything.' : 'Only the owner can change this.'}>
      <SettingsRow label="Level">
        <ChoiceList name="level" label="Level" value={level} onChange={choose} disabled={!canChange || saving} options={LEVELS.map((l) => ({ ...l, text: `${l.text} ${l.fit}` }))} />
      </SettingsRow>
      {level === 'SIMPLE' && (
        <SettingsRow label="Add one thing" description="Turn on only what you need.">
          <ul aria-label="Extra screens" className="-mx-4 max-w-md sm:-mx-6">
            {FEATURES.map((f) => <SwitchRow key={f.id} label={f.name} hint={f.text} on={extras.includes(f.id)} busy={!canChange || saving} onToggle={() => toggle(f)} />)}
          </ul>
        </SettingsRow>
      )}
      <SettingsRow label="What you do" description="Decides which ready-made goals and checklists you are offered." htmlFor="business">
        <select id="business" value={company.business || ''} onChange={(e) => save({ business: e.target.value }, 'Saved')} disabled={!canChange || saving} className="ws-input max-w-md">
          {!company.business && <option value="" disabled>Choose...</option>}
          {BUSINESSES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {canChange && <Link to="/setup/ready" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-fg-2 underline underline-offset-4 hover:text-fg">See ready-made goals and checklists</Link>}
      </SettingsRow>
      <SettingsRow label="Where you work" description="Decides if a new task asks for a photo. You can change that on each task." htmlFor="workplace">
        <select id="workplace" value={company.workplace || ''} onChange={(e) => save({ workplace: e.target.value }, 'Saved')} disabled={!canChange || saving} className="ws-input max-w-md">
          {!company.workplace && <option value="" disabled>Choose...</option>}
          {WORKPLACES.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </SettingsRow>
    </SettingsSection>
  );
}
