import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import AuthShell from '../AuthShell';
import { Spinner } from '../Brand';

const BIG = '!h-12 w-full !rounded-full !text-base';

/** All someone sees who signs in while their account is being deleted: when it ends, and the way back. */
export default function AccountClosing() {
  const { user, logout, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const until = new Date(user.closes_on);
  const over = until <= new Date();

  const keep = async () => {
    setBusy(true);
    try {
      await API.post('/auth/account/keep');
      await refreshProfile();
      toast.success('Your account is back');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not do that. Try again.');
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={over ? 'Your account was deleted' : 'Your account is being deleted'}
      subtitle={over
        ? 'The 7 days are over, so it cannot come back.'
        : `Your details are removed for good on ${until.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}. Until then you can keep the account, with your companies and chats as they were.`}
    >
      <div className="space-y-3">
        {!over && <button type="button" onClick={keep} disabled={busy} className={`ws-btn-primary ${BIG}`}>{busy ? <Spinner className="w-5" /> : 'Keep my account'}</button>}
        <button type="button" onClick={() => logout()} disabled={busy} className={`ws-btn-secondary ${BIG}`}>Sign out</button>
      </div>
    </AuthShell>
  );
}
