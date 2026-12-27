import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useBeside from '../hooks/useBeside';
import useAsked from '../hooks/useAsked';
import useLoad from '../hooks/useLoad';
import { usePermissions } from '../hooks/usePermissions';
import { ago } from '../utils/ago';
import { matching } from '../utils/customers';
import AccessRestricted from '../components/AccessRestricted';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import PageHeader from '../components/PageHeader';
import SearchInput from '../components/SearchInput';
import { PlusIcon } from '../components/Icons';
import { RouteSkeleton } from '../components/SkeletonLoader';
import CustomerForm from '../components/customers/CustomerForm';
import Avatar from '../components/ui/Avatar';
import Segmented from '../components/ui/Segmented';
import SidePanel from '../components/ui/SidePanel';
import CustomerDetail from './CustomerDetail';

const AREAS = ['customers', 'tasks'];
const PAGE = 100;

/** Everyone the company works for (docs/customers.md). */
export default function Customers() {
  const { mayAll } = usePermissions();
  if (!mayAll('CUSTOMERS_SEE')) return <AccessRestricted message="This page is for people who look after customers. The owner decides who that is." />;
  return <List />;
}

function List() {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;
  const navigate = useNavigate();
  const beside = useBeside('customer');
  const [customers, setCustomers] = useState([]);
  const [query, setQuery] = useState('');
  const [which, setWhich] = useState('ALL');
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/customers`);
    return () => setCustomers(data.customers);
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, AREAS);
  useAsked({ create: () => setAdding(true) }, !loading);

  if (beside.id && !beside.wide) return <Navigate to={`/customers/${beside.id}`} replace />;
  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const withWork = customers.filter((c) => c.open > 0);
  // The ones worked for last come first; while searching, the best match does.
  const recent = [...(which === 'OPEN' ? withWork : customers)].sort((a, b) => String(b.last_at || '').localeCompare(String(a.last_at || '')));
  const found = matching(recent, query);
  const add = <button type="button" onClick={() => setAdding(true)} className="ws-btn-primary"><PlusIcon className="h-4 w-4" /> New customer</button>;
  const saved = ({ id }) => {
    setAdding(false);
    reload({ quiet: true });
    if (beside.wide) beside.open(id); else navigate(`/customers/${id}`);
  };

  return (
    <div className="w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Customers" description="Who you work for, how to reach them, and what was done." actions={customers.length > 0 && add} />
      {!customers.length ? (
        <section className="ws-section">
          <EmptyState scene="people" title="No customers yet" description="Write a customer’s name on a task and they appear here. Or add one now, with a phone number and an address." action={add} />
        </section>
      ) : (
        <section aria-label="Customers" className="ws-section">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 sm:px-5">
            <SearchInput value={query} onChange={(v) => { setQuery(v); setShown(PAGE); }} placeholder="Search by name or phone" label="Search customers" className="min-w-0 flex-1 basis-56" inputClassName="!pl-9" />
            <Segmented label="Which customers" value={which} onChange={setWhich} options={[{ value: 'ALL', label: `All ${customers.length}` }, { value: 'OPEN', label: `Open work ${withWork.length}` }]} />
          </div>
          {!found.length ? (
            <EmptyState scene="people" title={query ? 'No one matches' : 'Nothing is open'} description={query ? 'Try another name or number.' : 'No customer is waiting for work right now.'} />
          ) : (
            <ul className="divide-y divide-line">
              {found.slice(0, shown).map((c) => (
                <li key={c.id} className={beside.id === c.id ? 'bg-surface-2' : ''}>
                  <Link to={`/customers/${c.id}`} onClick={beside.onLink(c.id)} aria-current={beside.id === c.id || undefined} className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-surface-2 lg:hover:bg-surface-2/60 sm:px-5">
                    <Avatar name={c.name} square />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{c.name}</span>
                      <span className="block truncate text-xs tabular-nums text-fg-3">{c.phone || (c.last_at ? `Last work ${ago(c.last_at)}` : 'No work yet')}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-fg-3">
                      {c.open > 0 && <span className="block text-fg">{c.open} open</span>}
                      {c.done > 0 && <span className="block">{c.done} done</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {found.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)} className="min-h-11 w-full px-4 py-2 text-left text-sm font-medium text-fg-3 hover:text-fg sm:px-5">Show more</button>}
        </section>
      )}
      {beside.id && (
        <SidePanel title="Customer" to={`/customers/${beside.id}`} onClose={beside.close}>
          <CustomerDetail id={beside.id} onClose={beside.close} onOther={beside.open} />
        </SidePanel>
      )}
      {adding && <CustomerForm companyId={companyId} onClose={() => setAdding(false)} onSaved={saved} />}
    </div>
  );
}
