import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, X, Users, Mail, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';

const getInviteStatusTone = (status) => {
  if (status === 'PENDING') return 'bg-warn-soft text-warn border border-warn/30';
  return 'bg-ok-soft text-ok border border-ok/30';
};

export default function InvitesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState(null);

  const selectedToken = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('token');
  }, [location.search]);

  const fetchInvites = async () => {
    try {
      const res = await API.get('/companies/my-invites');
      if (res.data.success) {
        setInvites(res.data.invitations || []);
      }
    } catch (err) {
      console.error('Failed to fetch invites:', err);
      toast.error('Could not load your pending invites.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvites();
  }, []);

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
        toast.success(action === 'ACCEPT' ? 'Invite accepted.' : 'Invite declined.');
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
      <div className="space-y-4 animate-fade-in max-w-4xl mx-auto">
        <div className="ws-card p-6">
          <div className="h-5 w-40 rounded-full bg-surface-3 animate-pulse mb-3" />
          <div className="h-4 w-full rounded-full bg-surface-2 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-fg tracking-tight flex items-center gap-2.5">
            <Mail className="w-7 h-7 text-accent-text shrink-0" />
            <span>Invitations</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-3 font-medium mt-1">
            Review company invites and decide whether to join the workspace.
          </p>
        </div>
      </div>

      {invites.length === 0 ? (
        <div className="ws-card p-12 text-center space-y-3">
          <Sparkles className="w-10 h-10 text-fg-3 mx-auto" />
          <div>
            <h2 className="text-base font-extrabold text-fg">No pending invites</h2>
            <p className="text-xs text-fg-3 mt-1">You’re all caught up for now.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {invites.map((invite) => (
            <div key={invite.id} className="ws-card p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-accent-text" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-fg truncate">{invite.companies?.name || 'Company'}</h2>
                      <span className={`inline-flex items-center rounded-full px-2 py-1 text-[10px] font-bold ${getInviteStatusTone(invite.status)}`}>
                        {invite.status}
                      </span>
                    </div>
                    <p className="text-xs text-fg-3 font-medium mt-1">
                      Invited as <span className="font-extrabold text-fg-2">{invite.role || 'Employee'}</span>
                    </p>
                    {invite.message && (
                      <p className="mt-2 text-sm text-fg-2 leading-relaxed">“{invite.message}”</p>
                    )}
                    <p className="mt-2 text-[10px] uppercase tracking-[0.18em] text-fg-3 font-bold">
                      Sent {invite.created_at ? new Date(invite.created_at).toLocaleDateString() : 'recently'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:ml-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRespond(invite, 'DECLINE')}
                    disabled={responding === `${invite.id}-DECLINE`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-extrabold text-fg-2 hover:bg-surface-2 disabled:opacity-60"
                  >
                    <X className="w-3.5 h-3.5" />
                    {responding === `${invite.id}-DECLINE` ? 'Declining...' : 'Decline'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRespond(invite, 'ACCEPT')}
                    disabled={responding === `${invite.id}-ACCEPT`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent text-white px-3 py-2 text-xs font-extrabold shadow-sm hover:brightness-95 disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {responding === `${invite.id}-ACCEPT` ? 'Accepting...' : 'Accept'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
