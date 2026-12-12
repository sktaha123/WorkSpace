import React, { useState } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader, Mark, Spinner } from '../components/Brand';
import GoalPreview from '../components/GoalPreview';
import Aurora from '../components/Aurora';

export default function AuthLayout() {
  const { user, loading, login, register, loginWithGoogle } = useAuth();

  const { pathname } = useLocation();
  // /register opens on the Create Account tab; the tab switch afterwards is local state.
  const [isSignUp, setIsSignUp] = useState(pathname === '/register');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    username: '',
    identifier: '', // Serves as either Email or Username during sign in
    password: '',
  });

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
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
      <div className="grid min-h-full lg:grid-cols-[1.15fr_1fr]">
        <aside className="ws-auth-aside hidden lg:flex flex-col items-center justify-center gap-8 border-r border-line bg-surface-2/40 px-10 py-12">
          <div className="w-full max-w-md">
            <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg">Goals and daily work, in one place.</h2>
            <p className="mt-2.5 text-sm text-fg-2">Set quarterly goals, update them with check-ins and see progress against time.</p>
          </div>
          <GoalPreview />
        </aside>

        <main className="flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-[350px]">
            <Mark className="w-11 text-fg" />
            <h1 className="mt-6 text-2xl font-semibold tracking-tight text-fg">
              {isSignUp ? 'Create your account' : 'Welcome back'}
            </h1>
            <p className="mt-1 text-sm text-fg-3">
              {isSignUp ? 'Then create a workspace or accept an invite.' : 'Sign in to your workspace.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
              {isSignUp && (
                <>
                  <label className={label} htmlFor="auth-name">
                    Full name
                    <input type="text" id="auth-name" name="name" required autoComplete="name" value={formData.name} onChange={handleChange} className={field} />
                  </label>
                  <label className={label} htmlFor="auth-username">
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
                <label className={label} htmlFor="auth-password">
                  Password
                  <input type="password" id="auth-password" name="password" required minLength={isSignUp ? 8 : undefined} autoComplete={isSignUp ? 'new-password' : 'current-password'} value={formData.password} onChange={handleChange} className={field} />
                </label>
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

            <button type="button" onClick={loginWithGoogle} className="ws-btn-secondary mt-2.5 h-11 w-full !gap-3">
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

            <p className="mt-5 text-xs text-fg-3">
              {isSignUp ? 'Already have an account?' : 'New here?'}{' '}
              <button type="button" onClick={() => setIsSignUp((value) => !value)} className="font-medium text-fg underline underline-offset-2">
                {isSignUp ? 'Sign in' : 'Create an account'}
              </button>
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
