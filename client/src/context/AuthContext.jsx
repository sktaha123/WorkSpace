import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { currentSession as readSession, signOut, supabase } from '../lib/supabase';
import API from '../services/api';
import { turnOffAlerts } from '../services/push';
import { clearSaved, peekSaved } from '../services/savedData';
import { clearOutbox } from '../services/outbox';
import { setComeBack } from '../services/comeBack';
import { stopJoining } from '../services/joining';
import { withRetry } from '../utils/retry';
import toast from 'react-hot-toast';

const AuthContext = createContext();

// Keeps the current object when a refetch brings the same data, so screens do not reload for nothing.
const keep = (next) => (prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [closedCompanies, setClosedCompanies] = useState([]); // that this person closed and can open again
  const [activeCompany, setActiveCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  // True when the workspace list could not be loaded, so "no company" is not mistaken for a new account.
  const [profileError, setProfileError] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const loadedFor = useRef(null); // whose profile is on screen
  const leaving = useRef(false); // signing out right now

  const showProfile = ({ user: person, memberships = [], closed_companies: closed = [] }) => {
    setUser(keep(person));
    loadedFor.current = person.id;
    setCompanies(keep(memberships));
    setClosedCompanies(keep(closed));

    // The company that was open last, or the first.
    const savedId = localStorage.getItem('worksphere_active_company_id');
    const found = memberships.find((m) => m.companies?.id === savedId) || memberships[0];
    setActiveCompany(keep(found?.companies ?? null));
    if (found) localStorage.setItem('worksphere_active_company_id', found.companies.id);
  };

  // Fetch profile and memberships from backend
  const fetchProfile = async (accessToken, sessionUser = null) => {
    try {
      const res = await withRetry(() => API.get('/auth/profile', {
        headers: { Authorization: `Bearer ${accessToken}` },
      }));
      if (res.data?.success && res.data.user) {
        showProfile(res.data);
        setProfileError(false);

        // Fetch unread notification count (best-effort) in the background
        API.get('/notifications?limit=1', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then(nr => {
            const count = nr.data?.unreadCount ?? 0;
            setUnreadNotifications(count);
            window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: count } }));
          })
          .catch(() => { /* non-blocking */ });

        return res.data.user;
      }
    } catch (err) {
      console.warn('Backend profile fetch failed, using session user:', err.message);
    }
    // A failed refresh keeps the workspace that is already open.
    if (sessionUser && loadedFor.current === sessionUser.id) return null;
    setProfileError(true);

    // Fallback to session user if backend API endpoint failed or returned empty
    if (sessionUser) {
      const fallbackUser = {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.user_metadata?.name || sessionUser.user_metadata?.full_name || sessionUser.email?.split('@')[0] || 'User',
        username: sessionUser.user_metadata?.username || sessionUser.email?.split('@')[0] || 'user',
        system_role: 'USER',
      };
      setUser(fallbackUser);
      return fallbackUser;
    }
    return null;
  };

  // Listen to Supabase auth state changes
  useEffect(() => {
    let mounted = true;

    const initSession = async () => {
      try {
        const currentSession = await readSession();
        if (mounted) {
          setSession(currentSession);
          if (currentSession?.access_token) {
            // Phones open with the profile they kept, while the current one is on its way.
            const saved = await peekSaved(currentSession.user.id, '/auth/profile');
            if (mounted && saved?.user?.id === currentSession.user.id && saved.memberships?.length) {
              showProfile(saved);
              setLoading(false);
            }
            await fetchProfile(currentSession.access_token, currentSession.user);
          }
        }
      } catch (err) {
        console.error('Session init error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initSession();

    // Subscribe to auth changes (login, logout, token refresh, OAuth redirect)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        if (!mounted) return;
        // initSession covers the first load. Supabase also repeats SIGNED_IN whenever the app comes back to the
        // foreground, and refreshes tokens hourly; neither changes who is signed in.
        if (event === 'INITIAL_SESSION') return;
        setSession(newSession);
        if (newSession && loadedFor.current === newSession.user?.id && ['SIGNED_IN', 'TOKEN_REFRESHED'].includes(event)) return;
        if (newSession?.access_token) {
          await fetchProfile(newSession.access_token, newSession.user);
        } else {
          loadedFor.current = null;
          clearSaved();
          setUser(null);
          setCompanies([]);
          setClosedCompanies([]);
          setActiveCompany(null);
        }
        setLoading(false);
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Register with Supabase Auth + create profile row
  const register = async ({ name, username, email, password, joinToken }) => {
    try {
      const handle = username.trim().toLowerCase();
      // Someone joining a team did not choose it, so the database adds a few characters when it is taken.
      if (!joinToken) {
        try {
          const check = await API.post('/auth/username-available', { username: handle });
          if (!check.data.available) {
            toast.error('That username is taken.');
            return false;
          }
        } catch (err) {
          toast.error(err.response?.data?.message || 'Could not check that username.');
          return false;
        }
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name, username: handle },
          // The email may be opened in another browser, which does not know about the invite.
          ...(joinToken && { emailRedirectTo: `${window.location.origin}/join/${joinToken}` }),
        },
      });

      if (error) {
        toast.error(error.message);
        return false;
      }

      // The database trigger creates the profile row; the browser never writes it.
      if (!data.session?.access_token) {
        return 'CONFIRM';
      }

      // Fetch profile and populate state
      await fetchProfile(data.session.access_token, data.user);

      toast.success('Account created');
      return true;
    } catch (err) {
      console.error('Registration error:', err);
      toast.error('Could not create your account. Try again.');
      return false;
    }
  };

  // Login with email OR username
  const login = async ({ emailOrUsername, password }) => {
    try {
      let email = emailOrUsername.trim();

      // No '@': treat as a username. The server signs in on our behalf, so the
      // account's email address is never sent to the browser.
      if (!email.includes('@')) {
        try {
          const res = await API.post('/auth/login', { username: email, password });
          const { data: sessionData, error: sessionError } = await supabase.auth.setSession(res.data.session);
          if (sessionError) throw sessionError;

          await fetchProfile(sessionData.session.access_token, sessionData.user);
          toast.success('Signed in');
          return true;
        } catch (err) {
          toast.error(err.response?.data?.message || 'Sign-in failed. Please try again.');
          return false;
        }
      }

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        toast.error(error.message);
        return false;
      }

      if (data.session?.access_token) {
        await fetchProfile(data.session.access_token, data.user);
      }

      toast.success('Signed in');
      return true;
    } catch (err) {
      console.error('Login error:', err);
      toast.error('Could not sign you in. Try again.');
      return false;
    }
  };

  // Google OAuth Login
  const loginWithGoogle = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin, // Sends user back to base origin so Supabase cleanly resolves the hash
        },
      });

      if (error) {
        toast.error(error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Google Auth Error:', err);
      toast.error('Google sign-in did not work. Try again.');
      return false;
    }
  };

  /** Google once more, for people who have no password to type (components/account/ProveItModal.jsx). */
  const signInAgain = async (path) => {
    setComeBack(path);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
    });
    if (error) toast.error(error.message);
  };

  // The account was closed on another device, or the owner closed the company: show that, instead of screens that all fail.
  useEffect(() => {
    const onClosing = () => { if (!leaving.current && session?.access_token) fetchProfile(session.access_token, session.user); };
    window.addEventListener('ws:closed', onClosing);
    return () => window.removeEventListener('ws:closed', onClosing);
  });

  // Logout
  const logout = async ({ message = 'Signed out' } = {}) => {
    leaving.current = true;
    await turnOffAlerts();
    await signOut();
    stopJoining();
    await Promise.all([clearSaved(), clearOutbox()]);
    localStorage.removeItem('worksphere_active_company_id');
    loadedFor.current = null;
    setUser(null);
    setSession(null);
    setCompanies([]);
    setClosedCompanies([]);
    setActiveCompany(null);
    leaving.current = false;
    toast.success(message);
  };

  // Company tenant switching
  const switchCompany = (company) => {
    setActiveCompany(company);
    localStorage.setItem('worksphere_active_company_id', company.id);
    toast.success(`Switched to ${company.name}`);
  };

  const updateActiveCompany = (updater) => {
    const resolved = typeof updater === 'function' ? updater(activeCompany) : updater;
    if (!resolved?.id) return;

    localStorage.setItem('worksphere_active_company_id', resolved.id);

    setActiveCompany(prev => {
      const current = prev ?? activeCompany;
      if (!current || current.id !== resolved.id) return resolved;
      return { ...current, ...resolved };
    });

    setCompanies(prev => prev.map(item => {
      const currentCompany = item?.companies ?? item;
      if (!currentCompany || currentCompany.id !== resolved.id) return item;
      return {
        ...item,
        companies: {
          ...currentCompany,
          ...resolved,
        },
      };
    }));
  };

  // Derive the current user's role in the active company
  const userRole = activeCompany
    ? (companies.find(m => m.companies?.id === activeCompany.id)?.role ?? null)
    : null;

  // Platform role from the database, set only on the server side.
  const isSuperAdmin = user?.system_role === 'SUPER_ADMIN';

  // Manual refresh of unread notification count (called by NotificationCenter)
  const refreshNotifCount = async () => {
    if (!session?.access_token) return;
    try {
      const nr = await API.get('/notifications?limit=1');
      const count = nr.data?.unreadCount ?? 0;
      setUnreadNotifications(count);
      window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: count } }));
    } catch { /* non-blocking */ }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        companies,
        closedCompanies,
        activeCompany,
        loading,
        profileError,
        userRole,
        isSuperAdmin,
        unreadNotifications,
        login,
        loginWithGoogle,
        signInAgain,
        register,
        logout,
        switchCompany,
        refreshNotifCount,
        refreshProfile: () => session?.access_token && fetchProfile(session.access_token, session.user),
        updateActiveCompany,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);