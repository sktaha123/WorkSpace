import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { currencyOf, money, totalOf } from '../../utils/work';

const OTHER = 'other';

/** What is charged for a task: lines from the price list, or written here. The price of a line can be changed for this task alone. */
export default function ItemsField({ id, items, services, onChange }) {
  const { activeCompany } = useAuth();
  const set = (index, more) => onChange(items.map((item, i) => (i === index ? { ...item, ...more } : item)));
  const add = (choice) => {
    if (choice === OTHER) { onChange([...items, { service: null, name: '', price: '', qty: 1 }]); return; }
    const service = services.find((s) => s.id === choice);
    const there = items.findIndex((i) => i.service === choice);
    if (there >= 0) set(there, { qty: Number(items[there].qty || 0) + 1 });
    else onChange([...items, { service: service.id, name: service.name, price: service.price, qty: 1 }]);
  };

  return (
    <div className="space-y-2">
      {items.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item, i) => (
            <li key={i} className="py-3">
              <div className="flex items-center gap-2">
                {item.service ? <span className="min-w-0 flex-1 break-words text-sm text-fg">{item.name}</span> : (
                  <input value={item.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="What it is for" placeholder="What it is for" maxLength={80} required className="ws-input min-w-0 flex-1" />
                )}
                <button type="button" onClick={() => onChange(items.filter((_, at) => at !== i))} aria-label={`Remove ${item.name || 'this line'}`} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-fg-3 hover:text-bad"><X className="h-4 w-4" /></button>
              </div>
              <div className="flex items-center gap-2 text-sm text-fg-3">
                <input type="number" inputMode="decimal" min="0.01" step="any" required value={item.qty} onChange={(e) => set(i, { qty: e.target.value })} aria-label={`How many of ${item.name || 'this'}`} className="ws-input !w-20 text-right" />
                <span>x {currencyOf(activeCompany)}</span>
                <input type="number" inputMode="decimal" min="0" step="any" required value={item.price} onChange={(e) => set(i, { price: e.target.value })} aria-label={`Price of ${item.name || 'this'}`} className="ws-input !w-28 text-right" />
                {Number(item.qty) !== 1 && <span className="ml-auto min-w-0 truncate tabular-nums text-fg-2">{money(activeCompany, totalOf([item]))}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <select id={id} value="" onChange={(e) => add(e.target.value)} className="ws-input">
        <option value="" disabled>{items.length ? 'Add another line' : 'Choose from the price list'}</option>
        {services.map((s) => <option key={s.id} value={s.id}>{s.name}, {money(activeCompany, s.price)}</option>)}
        <option value={OTHER}>Something else</option>
      </select>
      {items.length > 1 && <p className="flex items-baseline justify-between text-sm text-fg-2">Together <span className="text-base font-medium tabular-nums text-fg">{money(activeCompany, totalOf(items))}</span></p>}
    </div>
  );
}
