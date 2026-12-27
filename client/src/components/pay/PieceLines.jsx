import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { currencyOf } from '../../utils/work';
import { PlusIcon } from '../Icons';

export const EMPTY_LINE = { item: '', amount: '' };
const MOST = 30;

/** What they make, with what each one pays. */
export default function PieceLines({ lines, onChange, items, amount }) {
  const { activeCompany } = useAuth();
  const sign = currencyOf(activeCompany);
  const set = (i, more) => onChange(lines.map((line, at) => (at === i ? { ...line, ...more } : line)));
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-xs font-medium text-fg-2">What do they make, and how much for each? ({sign})</legend>
      {lines.map((line, i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={line.item} onChange={(e) => set(i, { item: e.target.value })} maxLength={60} list="piece-items" aria-label={`Piece ${i + 1}`} placeholder={['Shirt', 'Trouser'][i] || 'Another piece'} autoComplete="off" className="ws-input min-w-0 flex-1" />
          <input type="number" inputMode="decimal" min="0.01" step="any" value={line.amount} onChange={(e) => set(i, { amount: e.target.value })} aria-label={`Amount for piece ${i + 1} in ${sign}`} placeholder={['12', '20'][i] || amount} className="ws-input !w-24 shrink-0" />
          {lines.length > 1 && <button type="button" onClick={() => onChange(lines.filter((_, at) => at !== i))} aria-label={`Remove piece ${i + 1}`} className="-mr-2 flex h-11 w-9 shrink-0 items-center justify-center text-fg-3 hover:text-bad"><X className="h-4 w-4" /></button>}
        </div>
      ))}
      <datalist id="piece-items">{items.map((i) => <option key={i.id} value={i.name} />)}</datalist>
      {lines.length < MOST && <button type="button" onClick={() => onChange([...lines, EMPTY_LINE])} className="flex min-h-11 items-center gap-2 text-sm font-medium text-fg-2 hover:text-fg"><PlusIcon className="h-4 w-4" /> Another piece</button>}
    </fieldset>
  );
}
