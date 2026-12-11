import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import AuthShell from '../components/AuthShell';

const MIN_LENGTH = 8; // keep equal to the minimum set in Supabase (Authentication, Sign In / Providers)

export default function ResetPassword() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState('checking'); // checking | ready | invalid
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Opening the emailed link makes the Supabase client sign the user in with a short-lived recovery
  // session (it reads the token from the address and fires PASSWORD_RECOVERY). That can happen before
  // this page mounts, so the current session is checked too. No session after a few seconds means the
  // link is expired, already used, or this page was opened directly.
  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (active && event === 'PASSWORD_RECOVERY') setPhase('ready');
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active && session) setPhase((p) => (p === 'checking' ? 'ready' : p));
    });
    const timer = setTimeout(() => {
      if (active) setPhase((p) => (p === 'checking' ? 'invalid' : p));
    }, 4000);
    return () => {
      active = false;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`);
    if (password !== confirm) return setError('The two passwords do not match.');
    setSaving(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setSaving(false);
      return setError(err.message || 'Could not update the password. Please request a new link.');
    }
    // End the temporary recovery session so the user proves the new password by signing in with it.
    await supabase.auth.signOut();
    toast.success('Password updated. Sign in with your new password.');
    return navigate('/login', { replace: true });
  };

  if (phase === 'checking') {
    return (
      <AuthShell title="Checking your link">
        <div className="flex justify-center py-4" role="status" aria-label="Checking your link">
          <div className="w-6 h-6 border-4 border-[#a3e635] border-t-transparent rounded-full animate-spin" />
        </div>
      </AuthShell>
    );
  }

  if (phase === 'invalid') {
    return (
      <AuthShell title="This link has expired" subtitle="Reset links work once and expire after a short time.">
        <Link to="/forgot-password" className="ws-btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 font-bold">
          Request a new link
        </Link>
        <div className="text-center pt-3 border-t border-slate-100">
          <Link to="/login" className="text-xs text-slate-900 font-bold hover:underline">Back to sign in</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle={`At least ${MIN_LENGTH} characters`}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1" htmlFor="new-password">New password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="new-password" type="password" required minLength={MIN_LENGTH} autoComplete="new-password"
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="ws-input w-full pl-10" placeholder="••••••••"
            />
          </div>
        </div>
        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1" htmlFor="confirm-password">Confirm password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="confirm-password" type="password" required minLength={MIN_LENGTH} autoComplete="new-password"
              value={confirm} onChange={(e) => setConfirm(e.target.value)}
              className="ws-input w-full pl-10" placeholder="••••••••"
            />
          </div>
        </div>
        {error && <p className="text-red-600 font-semibold" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="ws-btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 font-bold"
        >
          {saving ? (
            <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <span>Update password</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
