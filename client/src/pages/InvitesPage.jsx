import PageHeader from '../components/PageHeader';
import React, { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import Avatar from '../components/ui/Avatar';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import API from '../services/api';
import { PageSkeleton } from '../components/SkeletonLoader';
import { Spinner } from '../components/Brand';

export default function InvitesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const [invites, setInvites] = useState([]);
  const [responding, setResponding] = useState(null);

  const selectedToken = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('token');
  }, [location.search]);

  const load = useCallback(async () => {
    const { data } = await API.get('/companies/my-invites');
    return () => setInvites(data.invitations || []);
  }, []);
  const { loading, failed, reload } = useLoad(load, ['notifications']);

  const handleRespond = async (invite, action) => {
    if (!invite?.token) return;
    setResponding(`${invite.id}-${action}`);

    try {
      const res = await API.post('/companies/invitations/respond', {
        token: invite.token,
        action,
      });

      if (res.data.success) {
        setInvites(prev => prev.filter(i => i.id !== invite.id));
        if (action === 'ACCEPT') await refreshProfile(); // adds the company to the switcher
        toast.success(action === 'ACCEPT' ? `You are in ${invite.companies?.name || 'the company'}` : 'Invitation declined');
        if (selectedToken === invite.token) {
          navigate('/dashboard', { replace: true });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not process this invite.');
    } finally {
      setResponding(null);
    }
  };

  if (loading) {
    return (
      <PageSkeleton rows={2} width="max-w-3xl" />
    );
  }
  if (failed) return <LoadFailed onRetry={reload} />;

  return (
    <div className="w-full max-w-3xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader title="Invitations" description="Companies that asked you to join. Accept one to work there." />

      {invites.length === 0 ? (
        <div className="ws-section px-6 py-12 text-center">
          <p className="text-sm font-semibold text-fg">No invitations waiting</p>
          <p className="mt-1 text-sm text-fg-3">When a company invites you, it appears here. If someone sent you a link, open that link again and tap Ask to join.</p>
        </div>
      ) : (
        <ul className="ws-section ws-stagger divide-y divide-line">
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
              <Avatar name={invite.companies?.name || 'Company'} src={invite.companies?.logo} size="lg" square />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold text-fg">{invite.companies?.name || 'Company'}</h2>
                <p className="text-xs text-fg-3">
                  Join as {String(invite.role || 'EMPLOYEE').toLowerCase()}
                  {invite.created_at && ` · sent ${new Date(invite.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                </p>
                {invite.message && <p className="mt-1 text-sm text-fg-2">“{invite.message}”</p>}
              </div>
              <div className="flex w-full justify-end gap-2 sm:w-auto">
                <button type="button" onClick={() => handleRespond(invite, 'DECLINE')} disabled={responding === `${invite.id}-DECLINE`} className="ws-btn-secondary">
                  {responding === `${invite.id}-DECLINE` ? <Spinner className="w-4" /> : <X className="h-4 w-4" />} {responding === `${invite.id}-DECLINE` ? 'Declining…' : 'Decline'}
                </button>
                <button type="button" onClick={() => handleRespond(invite, 'ACCEPT')} disabled={responding === `${invite.id}-ACCEPT`} className="ws-btn-primary">
                  {responding === `${invite.id}-ACCEPT` ? <Spinner className="w-4" /> : <Check className="h-4 w-4" />} {responding === `${invite.id}-ACCEPT` ? 'Accepting…' : 'Accept'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
