import React, { useState } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Loader, Mark, Spinner } from '../components/Brand';
import ProductTour from '../components/auth/ProductTour';
import Segmented from '../components/ui/Segmented';
import Aurora from '../components/Aurora';

// Google refuses to sign people in inside the browsers built into these apps, and most visitors from an
// Instagram ad arrive in one. Email sign-up works there.
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly/i.test(navigator.userAgent);

// "Sam Carter" gives "sam.carter". A suggestion only: it stops once the person edits the username.
const suggestUsername = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 24);

export default function AuthLayout() {
  const { user, loading, login, register, loginWithGoogle } = useAuth();

  const { pathname } = useLocation();
  // /register opens on the Create Account tab; the tab switch afterwards is local state.
  const [isSignUp, setIsSignUp] = useState(pathname === '/register');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [ownUsername, setOwnUsername] = useState(false);
  const [googleBlocked] = useState(inAppBrowser);

  const [formData, setFormData] = useState({
    name: '',
    username: '',
    identifier: '', // Serves as either Email or Username during sign in
    password: '',
  });

  // Where the pointer is over the panel, for the light that follows it along the border.
  const trackLight = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - box.top}px`);
  };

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
        await register({
          name: formData.name,
          username: formData.username,
          email: formData.identifier,
          password: formData.password,
        });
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
    return <Loader fullScreen label="Loading WorkSphere" />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const field = 'ws-input mt-1.5 w-full';
  const label = 'block text-xs font-medium text-fg-2';

  return (
    // The page root never scrolls (see index.css), so this frame scrolls itself.
    <div className="fixed inset-0 overflow-y-auto ws-ambient">
      <Aurora />
      <div className="grid min-h-full content-start lg:grid-cols-[1.4fr_1fr] lg:content-stretch">
        <ProductTour
          onStart={() => {
            setIsSignUp(true);
            // Let the sign-up fields appear before moving to the first one.
            setTimeout(() => document.getElementById('auth-name')?.focus(), 50);
          }}
        />

        <main className="order-1 flex items-center justify-center px-5 py-10 sm:px-6 lg:order-2 lg:py-6">
          <div onPointerMove={trackLight} className="ws-auth-panel ws-enter w-full max-w-[400px] sm:p-8 [@media(max-height:760px)]:sm:p-5">
            {/* Below the large breakpoint the tour sits under the form, so say what this is up here. */}
            <div className="mb-7 lg:hidden">
              <Link to="/" className="flex items-center gap-2 text-fg">
                <Mark className="w-8" />
                <span className="text-sm font-semibold tracking-tight">WorkSphere</span>
              </Link>
              <p className="mt-4 text-balance text-xl font-semibold leading-snug tracking-tight text-fg">Know where the work stands without asking.</p>
              <a href="#how-it-works" className="mt-1.5 inline-block text-xs text-fg-2 underline underline-offset-2">See how it works</a>
            </div>

            <Segmented
              label="Sign in or create an account"
              className="mb-6 !grid w-full grid-cols-2 [@media(max-height:760px)]:mb-4"
              options={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'Create account' }]}
              value={isSignUp ? 'up' : 'in'}
              onChange={(value) => setIsSignUp(value === 'up')}
            />
            <h1 className="text-2xl font-semibold tracking-tight text-fg">
              {isSignUp ? 'Create your account' : 'Welcome back'}
            </h1>
            <p className="mt-1 text-sm text-fg-3">
              {isSignUp ? 'Then create a workspace or accept an invite.' : 'Sign in to your workspace.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
              {isSignUp && (
                <>
                  <label className={`${label} ws-rise`} htmlFor="auth-name">
                    Full name
                    <input type="text" id="auth-name" name="name" required autoComplete="name" value={formData.name} onChange={handleChange} className={field} />
                  </label>
                  <label className={`${label} ws-rise`} htmlFor="auth-username">
                    Username
                    <input type="text" id="auth-username" name="username" required autoComplete="username" value={formData.username} onChange={handleChange} className={field} />
                  </label>
                </>
              )}

              <label className={label} htmlFor="auth-identifier">
                {isSignUp ? 'Work email' : 'Email or username'}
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
                    className="absolute bottom-0 right-0 top-1.5 flex w-11 items-center justify-center rounded-lg text-fg-3 hover:text-fg"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {isSignUp ? (
                  <p className="mt-1.5 text-xs text-fg-3">Use at least 8 characters.</p>
                ) : (
                  <p className="mt-1.5 text-right">
                    <Link to="/forgot-password" className="text-xs text-fg-2 hover:text-fg hover:underline">
                      Forgot password?
                    </Link>
                  </p>
                )}
              </div>

              <button type="submit" disabled={isSubmitting} className="ws-btn-primary h-11 w-full">
                {isSubmitting && <Spinner className="w-4" />}
                {isSubmitting ? (isSignUp ? 'Creating account' : 'Signing in') : isSignUp ? 'Create account' : 'Sign in'}
              </button>
            </form>

            {googleBlocked ? (
              <p className="mt-4 text-[13px] leading-relaxed text-fg-3">To use Google instead, open this page in your own browser. Google does not allow sign-in from inside this app.</p>
            ) : (<>
            <div className="my-4 flex items-center gap-3 text-[11px] text-fg-3" aria-hidden="true">
              <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
            </div>
            <button type="button" onClick={loginWithGoogle} className="ws-btn-secondary h-11 w-full !gap-3">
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
            </>)}

          </div>
        </main>
      </div>
    </div>
  );
}
