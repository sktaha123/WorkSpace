import { useCallback, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import useLoad from '../../hooks/useLoad';
import { CURRENCIES, currencyOf, money } from '../../utils/work';
import { Spinner } from '../Brand';
import LoadFailed from '../LoadFailed';
import Modal from '../Modal';
import { SkeletonBody } from '../SkeletonLoader';
import { SettingsRow, SettingsSection } from '../settings/SettingsLayout';

const EMPTY = { name: '', price: '' };

function Fields({ id, value, onChange, currency }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="block text-xs font-medium text-fg-2">What it is</label>
        <input id={`${id}-name`} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} maxLength={80} required placeholder="Haircut" autoComplete="off" className="ws-input" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-price`} className="block text-xs font-medium text-fg-2">Price ({currency})</label>
        <input id={`${id}-price`} type="number" inputMode="decimal" min="0" step="any" value={value.price} onChange={(e) => onChange({ ...value, price: e.target.value })} required placeholder="300" className="ws-input" />
      </div>
    </div>
  );
}

/** What the company does or sells, and for how much (docs/prices.md). */
export default function PricesSection({ onCurrency, saving }) {
  const { activeCompany } = useAuth();
  const confirm = useConfirm();
  const path = `/companies/${activeCompany.id}/services`;
  const currency = currencyOf(activeCompany);
  const [services, setServices] = useState([]);
  const [fresh, setFresh] = useState(EMPTY);
  const [open, setOpen] = useState(null); // { id, name, price }
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await API.get(path);
    return () => setServices(data.services);
  }, [path]);
  const { loading, failed, reload } = useLoad(load, ['company']);

  const change = async (request, done, then) => {
    setBusy(true);
    try {
      await request();
      toast.success(done);
      then();
      reload({ quiet: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const add = (e) => { e.preventDefault(); change(() => API.post(path, fresh), 'Added to the price list', () => { setFresh(EMPTY); document.getElementById('new-price-name')?.focus(); }); };
  const save = (e) => { e.preventDefault(); change(() => API.patch(`${path}/${open.id}`, { name: open.name, price: open.price }), 'Saved', () => setOpen(null)); };
  const remove = async () => {
    if (!(await confirm({ title: `Take ${open.name} off the list?`, message: 'It can no longer be chosen. Work that has it already keeps it.', confirmLabel: 'Take it off', tone: 'danger' }))) return;
    change(() => API.delete(`${path}/${open.id}`), 'It is off the list', () => setOpen(null));
  };

  return (
    <SettingsSection id="prices" title="Price list" description="What you do or sell. Choose from it on a task, and the app adds up what was earned.">
      <form onSubmit={add} className="space-y-3 px-4 py-4 sm:px-5">
        <Fields id="new-price" value={fresh} onChange={setFresh} currency={currency} />
        <button type="submit" disabled={busy || !fresh.name.trim() || fresh.price === ''} className="ws-btn-primary max-lg:min-h-12 max-lg:w-full">{busy && !open && <Spinner className="w-4" />}Add</button>
      </form>
      {failed ? <LoadFailed onRetry={reload} /> : loading ? <div className="p-4"><SkeletonBody rows={3} /></div> : services.length === 0 ? (
        <p className="px-4 py-4 text-sm text-fg-3 sm:px-5">Nothing here yet. Start with what you do most often.</p>
      ) : (
        <ul aria-label="Price list" className="divide-y divide-line">
          {services.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setOpen({ ...s, price: String(Number(s.price)) })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2 sm:px-5 lg:hover:bg-surface-2/60">
                <span className="min-w-0 flex-1 break-words text-sm text-fg">{s.name}</span>
                <span className="shrink-0 text-sm font-medium tabular-nums text-fg">{money(activeCompany, s.price)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <SettingsRow label="Currency" description="The sign in front of every price." htmlFor="currency">
        <select id="currency" value={currency} onChange={(e) => onCurrency(e.target.value)} disabled={saving} className="ws-input max-w-md">
          {CURRENCIES.map(([sign, name]) => <option key={sign} value={sign}>{sign} {name}</option>)}
        </select>
      </SettingsRow>
      <Modal isOpen={Boolean(open)} onClose={() => setOpen(null)} title="Change the price" variant="sheet">
        {open && (
          <form onSubmit={save} className="space-y-4">
            <Fields id="price" value={open} onChange={setOpen} currency={currency} />
            <p className="text-xs text-fg-3">Work that has it already keeps its old price.</p>
            <button type="submit" disabled={busy} className="ws-btn-primary min-h-12 w-full">{busy && <Spinner className="w-4" />}Save</button>
            <button type="button" onClick={remove} disabled={busy} className="ws-btn-secondary w-full !text-fg-3 hover:!text-bad">Take it off the list</button>
          </form>
        )}
      </Modal>
    </SettingsSection>
  );
}
