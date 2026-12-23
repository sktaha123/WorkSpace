import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AuthShell from '../components/AuthShell';
import { Spinner } from '../components/Brand';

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
        <div className="space-y-5 text-sm">
          <p className="text-fg-2 font-medium" role="status">
            If an account exists for that address, we have sent a link to reset your password. The link
            expires after a short time. Check your spam folder if it does not arrive.
          </p>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            disabled={cooldown > 0}
            className="font-medium text-fg hover:underline disabled:text-fg-3 disabled:no-underline"
          >
            {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send again'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5 text-sm">
          <div>
            <label className="mb-2 block text-sm font-medium text-fg-2" htmlFor="reset-email">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="ws-input !h-12 w-full pl-10"
                placeholder="name@company.com"
              />
            </div>
          </div>
          {error && <p className="text-bad" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={status === 'sending' || cooldown > 0}
            className="ws-btn-primary !h-12 w-full !rounded-full !text-base"
          >
            {status === 'sending' ? (
              <Spinner className="w-4" />
            ) : (
              <>
                <span>Send reset link</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
      <div className="mt-8">
        <Link to="/login" className="text-base font-medium text-fg underline decoration-accent decoration-2 underline-offset-4 hover:decoration-fg">Back to sign in</Link>
      </div>
    </AuthShell>
  );
}
