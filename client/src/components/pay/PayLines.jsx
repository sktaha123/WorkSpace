import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { lineText, paidMoney } from '../../utils/pay';

/** What a month is made of. `onRemove` takes out an extra or an advance. */
export default function PayLines({ row, onRemove }) {
  const { activeCompany } = useAuth();
  const amount = paidMoney(activeCompany, row);
  const company = row.paid ? { currency: row.paid.currency } : activeCompany;
  return (
    <ul className="divide-y divide-line">
      {row.lines.map((line, i) => {
        const { name, how } = lineText(company, line);
        return (
          <li key={line.id || i} className="flex min-h-14 items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm text-fg">{name}</span>
              {how && <span className="block text-xs tabular-nums text-fg-3">{how}</span>}
            </span>
            <span className="shrink-0 text-sm font-medium tabular-nums text-fg">{amount(line.amount)}</span>
            {onRemove && line.kind === 'EXTRA' && <button type="button" onClick={() => onRemove(line)} aria-label={`Remove ${name}`} className="-mr-3 flex h-11 w-9 shrink-0 items-center justify-center text-fg-3 hover:text-bad"><X className="h-4 w-4" /></button>}
          </li>
        );
      })}
      <li className="flex items-baseline justify-between gap-3 py-3.5"><span className="text-sm font-medium text-fg">Together</span><span className="text-lg font-medium tabular-nums text-fg">{amount(row.total)}</span></li>
    </ul>
  );
}
