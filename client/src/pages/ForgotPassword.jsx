import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AuthShell from '../components/AuthShell';

const COOLDOWN_SECONDS = 60;

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setStatus('sending');
    setError('');
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // Same neutral message whether or not the address has an account, so this page cannot be used to
    // find out who is registered. Only an explicit rate-limit response is surfaced, because the user
    // can act on it.
    if (err && (err.status === 429 || /rate limit|too many/i.test(err.message || ''))) {
      setStatus('idle');
      setError('Too many requests. Please wait a few minutes and try again.');
      return;
    }
    setStatus('sent');
    setCooldown(COOLDOWN_SECONDS);
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter the email address you signed up with">
      {status === 'sent' ? (
        <div className="space-y-4 text-xs">
          <p className="text-slate-700 font-medium" role="status">
            If an account exists for that address, we have sent a link to reset your password. The link
            expires after a short time. Check your spam folder if it does not arrive.
          </p>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            disabled={cooldown > 0}
            className="text-slate-900 font-bold hover:underline disabled:text-slate-400 disabled:no-underline"
          >
            {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send again'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-bold uppercase mb-1" htmlFor="reset-email">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="ws-input w-full pl-10"
                placeholder="name@company.com"
              />
            </div>
          </div>
          {error && <p className="text-red-600 font-semibold" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={status === 'sending' || cooldown > 0}
            className="ws-btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 font-bold"
          >
            {status === 'sending' ? (
              <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Send reset link</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
      <div className="text-center pt-3 border-t border-slate-100">
        <Link to="/login" className="text-xs text-slate-900 font-bold hover:underline">Back to sign in</Link>
      </div>
    </AuthShell>
  );
}
