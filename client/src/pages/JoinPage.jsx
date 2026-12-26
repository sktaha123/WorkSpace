import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import AuthShell from '../components/AuthShell';
import StartingUp from '../components/StartingUp';
import { Spinner } from '../components/Brand';
import { inAppBrowser } from '../utils/inAppBrowser';
import { joining, startJoining, stopJoining } from '../services/joining';

const BIG = '!h-12 w-full !rounded-full !text-base';

/** What an invite link opens: sign in, then ask to join (docs/join-by-link.md). */
export default function JoinPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, loading: signingIn, companies, loginWithGoogle, refreshProfile } = useAuth();
  const [invite, setInvite] = useState(null); // { company, invitedBy } or { problem }
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [googleBlocked] = useState(inAppBrowser);
  const continued = useRef(false);

  const load = useCallback(async () => {
    try {
      const { data } = await API.get(`/join/${token}`);
      return () => setInvite(data);
    } catch (err) {
      if (err.response?.status !== 404) throw err;
      return () => { stopJoining(); setInvite({ problem: err.response.data?.message || 'This link no longer works. Ask for a new one.' }); };
    }
  }, [token]);
  const { loading, failed, reload } = useLoad(load);

  const ask = async () => {
    stopJoining(); // whatever happens now is shown here
    setBusy(true);
    try {
      const { data } = await API.post(`/join/${token}`);
      if (data.status === 'MEMBER') {
        localStorage.setItem('worksphere_active_company_id', data.company.id);
        await refreshProfile();
        toast.success(`You are in ${data.company.name}`);
        navigate('/dashboard', { replace: true });
      } else if (companies.length) {
        setSent(true);
      } else {
        navigate('/dashboard', { replace: true }); // CompanyGate says who they are waiting for
      }
    } catch (err) {
      if ([403, 404].includes(err.response?.status)) setInvite({ problem: err.response.data.message });
      else toast.error(err.response?.data?.message || 'Could not send your request. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Back from signing in: they already chose to join.
  useEffect(() => {
    if (!user || !invite?.company || continued.current || joining()?.token !== token) return;
    continued.current = true;
    ask();
  });

  if (signingIn || loading) return <StartingUp />;

  if (failed) {
    return (
      <AuthShell title="This page did not load" subtitle="Check your connection, then try again.">
        <button type="button" onClick={() => reload()} className={`ws-btn-primary ${BIG}`}>Try again</button>
      </AuthShell>
    );
  }
  if (invite.problem) {
    return (
      <AuthShell title="You cannot join with this link" subtitle={invite.problem}>
        <Link to={user ? '/dashboard' : '/'} reloadDocument={!user} className={`ws-btn-secondary ${BIG}`}>{user ? 'Go to Home' : 'Go to Goalstrand'}</Link>
      </AuthShell>
    );
  }

  const { company, invitedBy } = invite;
  const accepter = invitedBy || 'The company';
  if (sent) {
    return (
      <AuthShell title="Request sent" subtitle={`${accepter} has to accept you first. ${company} then appears in your list of companies.`} progress={1}>
        <Link to="/dashboard" className={`ws-btn-primary ${BIG}`}>Go to Home</Link>
      </AuthShell>
    );
  }

  const remember = () => startJoining(token, company);
  const google = async () => {
    remember();
    setBusy(true);
    if (!(await loginWithGoogle())) setBusy(false);
  };

  return (
    <AuthShell
      title={`Join ${company}`}
      subtitle={`${invitedBy ? `${invitedBy} invited you. ` : ''}You will see your tasks here and send photos of finished work.`}
      progress={user ? 0.7 : 0.3}
    >
      <div className="space-y-3">
        {user ? (
          <button type="button" onClick={ask} disabled={busy} className={`ws-btn-primary ${BIG}`}>
            {busy && <Spinner className="w-4" />}{busy ? 'Sending' : 'Ask to join'}
          </button>
        ) : (
          <>
            {!googleBlocked && (
              <button type="button" onClick={google} disabled={busy} className={`ws-btn-primary ${BIG}`}>
                {busy && <Spinner className="w-4" />}Continue with Google
              </button>
            )}
            <Link to="/register" onClick={remember} className={`${googleBlocked ? 'ws-btn-primary' : 'ws-btn-secondary'} ${BIG}`}>
              {googleBlocked ? 'Continue with email' : 'Use email instead'}
            </Link>
          </>
        )}
      </div>
      <p className="mt-4 text-sm text-fg-3">
        {user ? `You are signed in as ${user.name || user.username}. ` : ''}{accepter} accepts you before you can see anything.
      </p>
      {!user && (
        <p className="mt-8 text-base text-fg-2">
          Have an account?{' '}
          <Link to="/login" onClick={remember} className="font-medium text-fg underline decoration-accent decoration-2 underline-offset-4 hover:decoration-fg">Sign in</Link>
        </p>
      )}
    </AuthShell>
  );
}
