import React, { useState } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import { Loader, Spinner } from '../components/Brand';
import { inAppBrowser } from '../utils/inAppBrowser';
import { joining } from '../services/joining';

// "Sam Carter" gives "sam.carter". A suggestion only: it stops once the person edits the username.
const suggestUsername = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 24);

export default function AuthLayout() {
  const { user, loading, login, register, loginWithGoogle } = useAuth();

  const { pathname } = useLocation();
  const isSignUp = pathname === '/register';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [ownUsername, setOwnUsername] = useState(false);
  const [invite] = useState(joining); // came from an invite link
  const [confirmEmail, setConfirmEmail] = useState('');
  const [googleBlocked] = useState(inAppBrowser);

  const [formData, setFormData] = useState({
    name: '',
    username: '',
    identifier: '', // Serves as either Email or Username during sign in
    password: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'username') setOwnUsername(Boolean(value));
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'name' && !ownUsername ? { username: suggestUsername(value) } : {}),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (isSignUp) {
        const made = await register({
          name: formData.name,
          username: formData.username,
          email: formData.identifier,
          password: formData.password,
          joinToken: invite?.token,
        });
        if (made === 'CONFIRM') setConfirmEmail(formData.identifier);
      } else {
        await login({
          emailOrUsername: formData.identifier,
          password: formData.password,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show the loader while Supabase validates an existing or Google session.
  if (loading) {
    return <Loader fullScreen label="Loading Goalstrand" />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  if (confirmEmail) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a link to ${confirmEmail}. Open it on this phone or computer to finish.`} progress={1}>
        <p className="text-sm text-fg-3">Nothing there after a few minutes? Look in your spam folder.</p>
      </AuthShell>
    );
  }

  const field = 'ws-input mt-2 !h-12 w-full';
  const label = 'block text-sm font-medium text-fg-2';
  const needed = isSignUp ? ['name', ...(invite ? [] : ['username']), 'identifier', 'password'] : ['identifier', 'password'];
  const filled = needed.filter((name) => formData[name]).length / needed.length;

  return (
    <AuthShell title={isSignUp ? 'Create your account' : 'Welcome back'} subtitle={invite ? `To join ${invite.company}` : undefined} progress={isSubmitting ? 1 : filled}>
      {/* One tap and no password to think of, so it comes first. */}
      {googleBlocked ? (
        <p className="mb-6 text-sm leading-relaxed text-fg-3">To use Google instead, open this page in your own browser. Google does not allow sign-in from inside this app.</p>
      ) : (<>
      <button type="button" onClick={loginWithGoogle} className="ws-btn-secondary !h-12 w-full !gap-3 !rounded-full !text-base">
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
          />
        </svg>
        Continue with Google
      </button>
      <div className="my-5 flex items-center gap-3 text-sm text-fg-3" aria-hidden="true">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      </>)}

      <form onSubmit={handleSubmit} className="space-y-5">
        {isSignUp && (
          <>
            <label className={`${label} ws-rise`} htmlFor="auth-name">
              Full name
              <input type="text" id="auth-name" name="name" required autoComplete="name" value={formData.name} onChange={handleChange} className={field} />
            </label>
            {/* People joining a team get one made from their name; it can be changed later. */}
            {!invite && <label className={`${label} ws-rise`} htmlFor="auth-username">
              Username
              <input type="text" id="auth-username" name="username" required autoComplete="username" value={formData.username} onChange={handleChange} className={field} />
            </label>}
          </>
        )}

        <label className={label} htmlFor="auth-identifier">
          {isSignUp ? 'Email' : 'Email or username'}
          <input type={isSignUp ? 'email' : 'text'} id="auth-identifier" name="identifier" required autoComplete={isSignUp ? 'email' : 'username'} value={formData.identifier} onChange={handleChange} className={field} />
        </label>

        <div>
          <label className={label} htmlFor="auth-password">Password</label>
          <div className="relative">
            <input type={showPassword ? 'text' : 'password'} id="auth-password" name="password" required minLength={isSignUp ? 8 : undefined} autoComplete={isSignUp ? 'new-password' : 'current-password'} value={formData.password} onChange={handleChange} className={`${field} !pr-11`} />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute bottom-0 right-0 top-2 flex w-12 items-center justify-center rounded-lg text-fg-3 hover:text-fg"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {isSignUp ? (
            <p className="mt-2 text-sm text-fg-3">Use at least 8 characters.</p>
          ) : (
            <p className="mt-1 text-right">
              <Link to="/forgot-password" className="inline-flex min-h-9 items-center text-sm text-fg-2 hover:text-fg hover:underline">
                Forgot password?
              </Link>
            </p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="ws-btn-primary !h-12 w-full !rounded-full !text-base">
          {isSubmitting && <Spinner className="w-4" />}
          {isSubmitting ? (isSignUp ? 'Creating account' : 'Signing in') : isSignUp ? 'Create account' : 'Sign in'}
        </button>
      </form>

      {isSignUp && (
        <p className="mt-4 text-sm text-fg-3">
          By creating an account you agree to the <Link to="/terms" className="underline underline-offset-4 hover:text-fg">Terms</Link>. Read what we keep in <Link to="/privacy" className="underline underline-offset-4 hover:text-fg">Privacy</Link>.
        </p>
      )}

      <p className="mt-8 text-base text-fg-2">
        {isSignUp ? 'Have an account?' : 'New here?'}{' '}
        <Link to={isSignUp ? '/login' : '/register'} className="font-medium text-fg underline decoration-accent decoration-2 underline-offset-4 hover:decoration-fg">{isSignUp ? 'Sign in' : 'Create an account'}</Link>
      </p>
    </AuthShell>
  );
}
