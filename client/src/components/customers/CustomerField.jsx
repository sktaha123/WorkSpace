import { useEffect, useId, useRef, useState } from 'react';
import API from '../../services/api';
import { usePermissions } from '../../hooks/usePermissions';
import { matching, sameName } from '../../utils/customers';

const MOST = 5;

/** The customer of a task. Whoever may see the customer list is helped with names from it; a new name joins it by itself. */
export default function CustomerField({ id, companyId, value, onChange, placeholder }) {
  const { may } = usePermissions();
  const sees = may('CUSTOMERS_SEE');
  const listId = useId();
  const asked = useRef(false);
  const [customers, setCustomers] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef(null);

  useEffect(() => {
    if (!open || !sees || asked.current) return;
    asked.current = true;
    API.get(`/companies/${companyId}/customers`).then((res) => setCustomers(res.data.customers)).catch((err) => { asked.current = false; console.error('Customers:', err); });
  }, [open, sees, companyId]);

  const found = matching(customers, value).slice(0, MOST);
  const shown = open && found.length > 0 && !(found.length === 1 && found[0].name === value);
  const isNew = sees && customers.length > 0 && value.trim() && !customers.some((c) => sameName(c.name, value));
  const choose = (name) => { onChange(name); setOpen(false); setActive(-1); };
  const onKeyDown = (e) => {
    if (!shown) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((at) => (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
    } else if (e.key === 'Enter' && found[active]) {
      e.preventDefault();
      choose(found[active].name);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input
        ref={input} id={id} value={value} placeholder={placeholder} maxLength={80} autoComplete="off" className="ws-input"
        role={sees ? 'combobox' : undefined} aria-expanded={sees ? shown : undefined} aria-controls={shown ? listId : undefined} aria-autocomplete={sees ? 'list' : undefined}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        onFocus={() => setOpen(true)} onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }} onKeyDown={onKeyDown}
      />
      {shown && (
        <ul id={listId} role="listbox" aria-label="Customers" className="mt-1.5 overflow-hidden rounded-xl border border-line">
          {found.map((c, i) => (
            <li key={c.id} role="option" id={`${listId}-${i}`} aria-selected={i === active}>
              <button
                type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(c.name)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-surface-2 ${i === active ? 'bg-surface-2' : ''}`}
              >
                <span className="min-w-0 truncate text-fg">{c.name}</span>
                {c.phone && <span className="shrink-0 text-xs tabular-nums text-fg-3">{c.phone}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {isNew && !shown && <p className="mt-1.5 text-xs text-fg-3">New. They join your customer list.</p>}
    </div>
  );
}
