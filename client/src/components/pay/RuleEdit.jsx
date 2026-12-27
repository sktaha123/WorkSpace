import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import { workToday } from '../../utils/days';
import { isShare, ruleText } from '../../utils/pay';
import { currencyOf } from '../../utils/work';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import { FromField } from './RuleForm';

/** Another amount for a rule, or the end of it, from a day on. */
export default function RuleEdit({ path, rule, who, onClose, onSaved }) {
  const { activeCompany } = useAuth();
  const confirm = useConfirm();
  const [amount, setAmount] = useState(String(rule.amount));
  const steps = rule.over_count !== null;
  const [over, setOver] = useState(String(rule.over_count ?? ''));
  const [from, setFrom] = useState(workToday());
  const [saving, setSaving] = useState(false);
  const run = async (request, done) => {
    setSaving(true);
    try {
      await request();
      toast.success(done);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
      setSaving(false);
    }
  };
  const save = (e) => { e.preventDefault(); run(() => API.patch(`${path}/rules/${rule.id}`, { amount, from, ...(steps && { over }) }), 'Rule changed'); };
  const stop = async () => {
    if (!(await confirm({ title: 'Stop this rule?', message: 'It no longer counts from the day you chose. What was earned before stays.', confirmLabel: 'Stop it', tone: 'danger' }))) return;
    run(() => API.delete(`${path}/rules/${rule.id}`, { params: { from } }), 'Rule stopped');
  };
  return (
    <Modal isOpen onClose={onClose} title="Change the rule" variant="sheet">
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-fg-2">{who} gets {ruleText(activeCompany, rule)}.</p>
        <div className="space-y-1.5">
          <label htmlFor="edit-amount" className="block text-xs font-medium text-fg-2">{isShare(rule) ? 'Percent' : `Amount (${currencyOf(activeCompany)})`}</label>
          <input id="edit-amount" type="number" inputMode="decimal" min="0.01" max={isShare(rule) ? 100 : undefined} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} className="ws-input" />
        </div>
        {steps && (
          <div className="space-y-1.5">
            <label htmlFor="edit-over" className="block text-xs font-medium text-fg-2">{rule.kind === 'OVER' ? 'Above how many?' : rule.kind === 'FULL' ? 'From how many days?' : 'From how many?'}</label>
            <input id="edit-over" type="number" inputMode="decimal" min={rule.kind === 'FULL' ? 1 : 0.01} max={rule.kind === 'FULL' ? 31 : undefined} step={rule.kind === 'FULL' ? 1 : 'any'} required value={over} onChange={(e) => setOver(e.target.value)} className="ws-input" />
          </div>
        )}
        <FromField id="edit-from" value={from} onChange={setFrom} label="From when" />
        <button type="submit" disabled={saving || (Number(amount) === rule.amount && (!steps || Number(over) === rule.over_count))} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Save</button>
        <button type="button" onClick={stop} disabled={saving} className="ws-btn-secondary w-full !text-fg-3 hover:!text-bad">Stop this rule</button>
      </form>
    </Modal>
  );
}
