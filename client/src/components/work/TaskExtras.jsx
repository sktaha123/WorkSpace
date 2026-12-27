import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import useServices from '../../hooks/useServices';
import { fieldText, itemText, money, totalOf } from '../../utils/work';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import DetailFields from './DetailFields';
import ItemsField from './ItemsField';

/** Fills in the details of a task, or its price: `what` is 'details' or 'items'. */
export function FillIn({ task, what, onClose, onSaved }) {
  const { activeCompany } = useAuth();
  const { services } = useServices(activeCompany.id);
  const [value, setValue] = useState(() => (what === 'items' ? task.sale?.items || [] : task.details || {}));
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.patch(`/companies/${activeCompany.id}/tasks/${task.id}/status`, { [what]: value });
      toast.success(what === 'items' ? 'Price saved' : 'Details saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} title={what === 'items' ? 'Price' : 'Details'} variant="sheet">
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-fg-3">{task.title}</p>
        {what === 'items' ? <ItemsField id="fill-items" items={value} services={services} onChange={setValue} /> : <DetailFields id="fill" value={value} onChange={setValue} />}
        <button type="submit" disabled={saving} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Save</button>
      </form>
    </Modal>
  );
}

const Line = ({ label, children }) => (
  <div className="flex min-h-12 items-center justify-between gap-4 py-2">
    <dt className="shrink-0 text-fg-3">{label}</dt>
    <dd className="min-w-0 break-words text-right text-fg">{children}</dd>
  </div>
);
const Change = ({ label, children, onClick }) => <button type="button" onClick={onClick} aria-label={label} className="min-h-11 rounded-lg text-sm font-medium text-fg-2 underline decoration-line-strong underline-offset-4 hover:text-fg">{children}</button>;

/** The price and the company's own details of a task, as rows of its list. Nothing for a company without them. */
export default function TaskExtras({ task, canPrice, canFill, onChanged }) {
  const { activeCompany: company } = useAuth();
  const { sees, services } = useServices(company.id);
  const [open, setOpen] = useState(null);
  const fields = company.task_fields || [];
  const items = task.sale?.items || [];
  const filled = fields.filter((f) => fieldText(company, f, task.details?.[f.id]));
  const prices = sees && (items.length > 0 || (canPrice && services.length > 0));

  return (
    <>
      {prices && (
        <Line label="Price">
          {items.length > 0 && <span className="block text-base font-medium tabular-nums">{money(company, task.sale.total)}</span>}
          {items.length > 0 && <span className="block text-xs text-fg-3">{items.map((i) => (items.length > 1 ? `${itemText(i)} ${money(company, totalOf([i]))}` : itemText(i))).join(', ')}</span>}
          {canPrice && <Change label={items.length ? 'Change the price' : 'Add a price'} onClick={() => setOpen('items')}>{items.length ? 'Change' : 'Add a price'}</Change>}
        </Line>
      )}
      {(canFill ? fields : filled).map((f) => <Line key={f.id} label={f.name}>{fieldText(company, f, task.details?.[f.id]) || <span className="text-fg-3">{f.required ? 'Must be filled in' : 'Empty'}</span>}</Line>)}
      {canFill && fields.length > 0 && <div className="flex justify-end"><Change onClick={() => setOpen('details')}>{filled.length ? 'Change the details' : 'Fill in the details'}</Change></div>}
      {open && <FillIn task={task} what={open} onClose={() => setOpen(null)} onSaved={onChanged} />}
    </>
  );
}
