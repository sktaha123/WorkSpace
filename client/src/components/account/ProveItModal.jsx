import { useState } from 'react';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { useAuth } from '../../context/AuthContext';

/**
 * A step that cannot be undone, which first asks for the password. People who sign in with Google have none, so when
 * their last sign-in was a while ago the server asks them to do that again (server/utils/prove-identity.js).
 * `onConfirm(password)` does it, and throws what the server answered.
 */
export default function ProveItModal({ isOpen, onClose, title, confirmLabel, busyLabel, blocked = false, comeBack, onConfirm, children }) {
  const { session, signInAgain } = useAuth();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState(null); // { message, code }
  const [busy, setBusy] = useState(false);
  const providers = session?.user?.app_metadata?.providers;
  const byGoogle = Boolean(providers?.length) && !providers.includes('email');
  const again = problem?.code === 'SIGN_IN_AGAIN';

  const close = () => { if (busy) return; setPassword(''); setProblem(null); onClose(); };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await onConfirm(password);
    } catch (err) {
      setProblem({ code: err.response?.data?.code, message: err.response?.data?.message || 'Could not reach the server. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={title}
      footer={(
        <>
          <button type="button" className="ws-btn-secondary" onClick={close} disabled={busy} data-autofocus>Cancel</button>
          {again
            ? <button type="button" className="ws-btn-primary" onClick={() => signInAgain(comeBack)}>Sign in with Google</button>
            : <button type="submit" form="prove-it" className="ws-btn-danger" disabled={busy || blocked}>{busy ? <><Spinner className="w-4" /> {busyLabel}</> : confirmLabel}</button>}
        </>
      )}
    >
      <form id="prove-it" onSubmit={submit} className="space-y-4">
        {children}
        {!byGoogle && (
          <div className="space-y-1.5">
            <label htmlFor="prove-password" className="text-xs font-medium text-fg-2">Your password</label>
            <input id="prove-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="ws-input" />
          </div>
        )}
        {problem && <p role="alert" className="text-sm text-bad">{problem.message}</p>}
      </form>
    </Modal>
  );
}
