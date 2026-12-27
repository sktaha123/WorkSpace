import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useConfirm } from '../../context/confirmStore';
import { Spinner } from '../Brand';
import Modal from '../Modal';

const LABEL = 'mb-1.5 block text-xs font-medium text-fg-2';
const formOf = (c) => ({ name: c?.name || '', phone: c?.phone || '', address: c?.address || '', note: c?.note || '' });

/** A new customer, or one that changes. `onSaved(customer)` gets the one that is there afterwards. */
export default function CustomerForm({ companyId, customer, onClose, onSaved }) {
  const confirm = useConfirm();
  const path = `/companies/${companyId}/customers`;
  const [before] = useState(() => formOf(customer));
  const [form, setForm] = useState(before);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // The name is in the list already: open that one, or make the two one.
  const settle = async (other) => {
    if (!customer) {
      if (await confirm({ title: `${other.name} is in the list already`, message: 'You can open it and add what is missing.', confirmLabel: 'Open it' })) onSaved(other);
      return;
    }
    const joins = await confirm({ title: `Join with ${other.name}?`, message: `${other.name} is in the list already. All work of ${customer.name} goes to ${other.name}, and ${customer.name} leaves the list. This cannot be undone.`, confirmLabel: 'Join them', tone: 'danger' });
    if (!joins) return;
    const { data } = await API.post(`${path}/${customer.id}/join`, { into: other.id });
    toast.success('They are one customer now');
    onSaved(data.customer);
  };

  const save = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(Object.entries(form).filter(([key, value]) => value.trim() !== before[key]));
    if (!Object.keys(changes).length) { onClose(); return; }
    setSaving(true);
    try {
      const { data } = await (customer ? API.patch(`${path}/${customer.id}`, changes) : API.post(path, form));
      toast.success(customer ? 'Customer saved' : 'Customer added');
      onSaved(data.customer);
    } catch (err) {
      const { other } = err.response?.data || {};
      try {
        if (err.response?.status === 409 && other) await settle(other);
        else toast.error(err.response?.data?.message || 'Could not save the customer.');
      } catch (joinError) {
        toast.error(joinError.response?.data?.message || 'Could not join them.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={customer ? 'Edit customer' : 'New customer'} variant="sheet">
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="customer-name" className={LABEL}>Name</label>
          <input id="customer-name" data-autofocus required maxLength={80} value={form.name} onChange={set('name')} placeholder="Sharma Clinic" autoComplete="off" className="ws-input w-full" />
          {customer && customer.name !== form.name.trim() && <p className="mt-1.5 text-xs text-fg-3">The new name goes on all their work too.</p>}
        </div>
        <div>
          <label htmlFor="customer-phone" className={LABEL}>Phone</label>
          <input id="customer-phone" type="tel" inputMode="tel" maxLength={25} value={form.phone} onChange={set('phone')} placeholder="98765 43210" autoComplete="off" className="ws-input w-full" />
        </div>
        <div>
          <label htmlFor="customer-address" className={LABEL}>Address</label>
          <textarea id="customer-address" rows={2} maxLength={300} value={form.address} onChange={set('address')} placeholder="12 Hill Road, Bandra West" className="ws-input w-full resize-none" />
        </div>
        <div>
          <label htmlFor="customer-note" className={LABEL}>Note</label>
          <textarea id="customer-note" rows={3} maxLength={1000} value={form.note} onChange={set('note')} placeholder="Closed on Mondays. Ask for Neha." className="ws-input w-full resize-none" />
          <p className="mt-1.5 text-xs text-fg-3">Only people who see the customer list can read it.</p>
        </div>
        <button type="submit" disabled={saving || !form.name.trim()} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}{customer ? 'Save' : 'Add customer'}</button>
      </form>
    </Modal>
  );
}
