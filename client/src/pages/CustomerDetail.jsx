import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/confirmStore';
import useLoad from '../hooks/useLoad';
import { usePermissions } from '../hooks/usePermissions';
import { shortDate } from '../utils/project';
import AccessRestricted from '../components/AccessRestricted';
import EmptyState from '../components/EmptyState';
import LoadFailed from '../components/LoadFailed';
import PageTitle from '../components/PageTitle';
import { PlusIcon, WriteIcon } from '../components/Icons';
import { RouteSkeleton, SkeletonBody } from '../components/SkeletonLoader';
import ContactLinks from '../components/customers/ContactLinks';
import CustomerForm from '../components/customers/CustomerForm';
import { dueOf } from '../components/tasks/taskMeta';
import useStages from '../hooks/useStages';
import { money, stageOf } from '../utils/work';
import MoreMenu from '../components/ui/MoreMenu';

const AREAS = ['customers', 'tasks'];
const ANSWERS = { GOOD: { text: 'They were happy', tone: 'text-ok' }, WRONG: { text: 'Something was wrong', tone: 'text-bad' } };

const Row = ({ id, title, about, tone = 'text-fg-3', side, children }) => (
  <li>
    <Link to="/tasks" state={{ openTask: id }} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 active:bg-surface-2 lg:hover:bg-surface-2/60 sm:px-5">
      <span className="min-w-0">
        <span className="block break-words text-sm text-fg">{title}</span>
        <span className={`mt-0.5 block text-xs ${tone}`}>{about}</span>
        {children}
      </span>
      {side && <span className={`shrink-0 text-xs ${side.late ? 'text-bad' : 'text-fg-3'}`}>{side.text}</span>}
    </Link>
  </li>
);

/** One customer: how to reach them, what is open for them and what was done (docs/customers.md). Beside the list with `id`. */
export default function CustomerDetail({ id, onClose, onOther }) {
  const { mayAll } = usePermissions();
  const params = useParams();
  if (!mayAll('CUSTOMERS_SEE')) return <AccessRestricted message="This page is for people who look after customers. The owner decides who that is." />;
  return <Customer key={id || params.customerId} id={id || params.customerId} beside={Boolean(id)} onClose={onClose} onOther={onOther} />;
}

function Customer({ id, beside, onClose, onOther }) {
  const { activeCompany } = useAuth();
  const { canCreateTask, isOwner } = usePermissions();
  const confirm = useConfirm();
  const stages = useStages();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [gone, setGone] = useState(false);
  const [editing, setEditing] = useState(false);
  const path = `/companies/${activeCompany?.id}/customers/${id}`;
  const load = useCallback(async () => {
    try {
      const { data } = await API.get(path);
      return () => { setCustomer(data.customer); setGone(false); };
    } catch (err) {
      if (err.response?.status !== 404) throw err;
      return () => setGone(true);
    }
  }, [path]);
  const { loading, failed, reload } = useLoad(load, AREAS);

  const leave = () => (beside ? onClose() : navigate('/customers'));
  const saved = (next) => {
    setEditing(false);
    if (next.id === id) reload({ quiet: true });
    else if (beside) onOther(next.id);
    else navigate(`/customers/${next.id}`, { replace: true });
  };
  const remove = async () => {
    if (!(await confirm({ title: `Delete ${customer.name}?`, message: 'They leave the customer list. This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await API.delete(path);
      toast.success('Customer deleted');
      leave();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete the customer.');
    }
  };

  if (failed) return <LoadFailed onRetry={reload} />;
  if (loading) return beside ? <SkeletonBody /> : <RouteSkeleton />;
  if (gone || !customer) return <EmptyState scene="people" title="This customer is no longer here" description="They may have been joined with another one." action={<button type="button" onClick={leave} className="ws-btn-secondary">{beside ? 'Close' : 'All customers'}</button>} />;

  const { open, done, done_count: doneCount } = customer;
  const card = beside ? '-mx-5 border-t border-line pt-3' : 'ws-section pt-4';
  const newTask = canCreateTask && (
    <button type="button" onClick={() => navigate('/tasks', { state: { create: true, customer: customer.name } })} className="ws-btn-primary min-h-11 w-full"><PlusIcon className="h-4 w-4" /> New task for them</button>
  );
  const stage = (t) => (t.stuck_reason ? 'Stuck' : stageOf(stages, t).title);

  return (
    <div className={beside ? 'space-y-5' : 'max-w-3xl space-y-3 px-4 py-4 sm:space-y-4 sm:px-6 sm:py-6 lg:px-8'}>
      {!beside && <Link to="/customers" className="inline-flex items-center gap-1 text-sm text-fg-3 hover:text-fg max-lg:hidden"><ChevronLeft className="h-4 w-4" /> All customers</Link>}
      <section aria-label="About them" className={beside ? '' : 'ws-section p-4 sm:p-5'}>
        <div className="flex items-start justify-between gap-3">
          {beside ? <h3 className="min-w-0 break-words text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{customer.name}</h3> : <PageTitle>{customer.name}</PageTitle>}
          <MoreMenu label="More for this customer" items={[
            { label: 'Edit customer', icon: WriteIcon, onClick: () => setEditing(true) },
            !open.length && !doneCount && { label: 'Delete', icon: Trash2, onClick: remove, danger: true },
          ]} />
        </div>
        {(customer.phone || customer.address) && (
          <div className="mt-2 space-y-1 text-sm text-fg-2">
            {customer.phone && <p className="tabular-nums">{customer.phone}</p>}
            {customer.address && <p className="whitespace-pre-line break-words">{customer.address}</p>}
          </div>
        )}
        {customer.note && <p className="mt-3 whitespace-pre-line break-words text-sm text-fg-3">{customer.note}</p>}
        {customer.phone || customer.address ? <ContactLinks {...customer} className="mt-4" /> : (
          <button type="button" onClick={() => setEditing(true)} className="ws-btn-secondary mt-4 min-h-11 w-full">Add their phone and address</button>
        )}
        {newTask && <div className="mt-2">{newTask}</div>}
      </section>

      <section aria-labelledby="customer-open" className={card}>
        <h2 id="customer-open" className="ws-h px-4 pb-1 sm:px-5">Open work {open.length > 0 && <span className="font-normal text-fg-3">{open.length}</span>}</h2>
        {open.length ? (
          <ul className="divide-y divide-line">{open.map((t) => <Row key={t.id} id={t.id} title={t.title} about={[stage(t), t.person?.name].filter(Boolean).join(', ')} tone={t.stuck_reason ? 'text-warn' : undefined} side={dueOf(t)} />)}</ul>
        ) : <p className="px-4 pb-4 pt-1 text-sm text-fg-3 sm:px-5">Nothing is open for them.</p>}
      </section>

      {done.length > 0 && (
        <section aria-labelledby="customer-done" className={card}>
          <h2 id="customer-done" className="ws-h px-4 pb-1 sm:px-5">Done <span className="font-normal text-fg-3">{doneCount}{customer.sold > 0 && `, worth ${money(activeCompany, customer.sold)}`}</span></h2>
          <ul className="divide-y divide-line">
            {done.map((t) => (
              <Row key={t.id} id={t.id} title={t.title} about={[t.person?.name, t.photo_count > 0 && `${t.photo_count} ${t.photo_count === 1 ? 'photo' : 'photos'}`].filter(Boolean).join(', ')} side={{ text: shortDate(t.at) }}>
                {t.answer && <span className={`mt-0.5 block break-words text-xs ${t.answer.answer === 'WRONG' && t.answer.settled_at ? 'text-fg-2' : ANSWERS[t.answer.answer]?.tone}`}>{ANSWERS[t.answer.answer]?.text}{t.answer.answer_note ? `: “${t.answer.answer_note}”` : ''}</span>}
              </Row>
            ))}
          </ul>
          {doneCount > done.length && <p className="px-4 py-3 text-xs text-fg-3 sm:px-5">These are the newest {done.length}.{isOwner ? ' The Excel file in Settings has all of them.' : ''}</p>}
        </section>
      )}

      {editing && <CustomerForm companyId={activeCompany.id} customer={customer} onClose={() => setEditing(false)} onSaved={saved} />}
    </div>
  );
}
