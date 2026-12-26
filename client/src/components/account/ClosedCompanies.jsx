import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../ui/Avatar';
import { Spinner } from '../Brand';

const dayOf = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** Companies this person closed and can still open again. Nothing when there are none. */
export default function ClosedCompanies() {
  const { closedCompanies, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [opening, setOpening] = useState(null);

  // Sent here after closing one. A moment later, because the screen first goes to its top.
  useEffect(() => {
    if (window.location.hash !== '#closed') return undefined;
    const timer = setTimeout(() => document.getElementById('closed')?.scrollIntoView({ block: 'center' }), 150);
    return () => clearTimeout(timer);
  }, []);

  const open = async (company) => {
    setOpening(company.id);
    try {
      await API.post(`/companies/${company.id}/reopen`);
      localStorage.setItem('worksphere_active_company_id', company.id); // the one to show once it is in the profile
      await refreshProfile();
      toast.success(`${company.name} is open again`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not open the company. Try again.');
      setOpening(null);
    }
  };

  return closedCompanies.map((company) => (
    <div key={company.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
      <Avatar name={company.name} src={company.logo} size="md" square />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{company.name}</p>
        <p className="text-xs text-fg-3">Closed. Deleted for good on {dayOf(company.erased_on)}</p>
      </div>
      <button type="button" onClick={() => open(company)} disabled={Boolean(opening)} className="ws-btn-secondary shrink-0">{opening === company.id ? <Spinner className="w-4" /> : 'Open again'}</button>
    </div>
  ));
}
