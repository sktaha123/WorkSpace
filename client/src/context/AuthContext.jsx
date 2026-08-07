import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import API from '../services/api';
import toast from 'react-hot-toast';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [activeCompany, setActiveCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // Fetch profile and memberships from backend
  const fetchProfile = async (accessToken, sessionUser = null) => {
    try {
      const res = await API.get('/auth/profile', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.data?.success && res.data.user) {
        setUser(res.data.user);
        const memberships = res.data.memberships || [];
        setCompanies(memberships);

        // Restore saved active company or pick first
        const savedId = localStorage.getItem('worksphere_active_company_id');
        const found = memberships.find(m => m.companies?.id === savedId);
        if (found) {
          setActiveCompany(found.companies);
        } else if (memberships.length > 0) {
          setActiveCompany(memberships[0].companies);
          localStorage.setItem('worksphere_active_company_id', memberships[0].companies.id);
        }

        // Fetch unread notification count (best-effort) in the background
        API.get('/notifications?unreadOnly=true', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then(nr => {
            const count = nr.data?.notifications?.length ?? 0;
            setUnreadNotifications(count);
            window.dispatchEvent(new CustomEvent('ws:notification-counts', { detail: { unread: count } }));
          })
          .catch(() => { /* non-blocking */ });

        return res.data.user;
      }
    } catch (err) {
      console.warn('Backend profile fetch failed, using session user:', err.message);
    }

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
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (mounted) {
          setSession(currentSession);
          if (currentSession?.access_token) {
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
        setSession(newSession);
        if (newSession?.access_token) {
          await fetchProfile(newSession.access_token, newSession.user);
        } else {
          setUser(null);
          setCompanies([]);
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
  const register = async ({ name, username, email, password }) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name, username },
        },
      });

      if (error) {
        toast.error(error.message);
        return false;
      }

      // Insert or upsert profile record in public.profiles table
      if (data.user) {
        const { error: profileError } = await supabase.from('profiles').upsert({
          id: data.user.id,
          name,
          username,
          system_role: 'USER',
        }, { onConflict: 'id' });

        if (profileError) {
          console.warn('Profile insert warning (handled):', profileError.message);
        }
      }

      // Fetch profile and populate state
      if (data.session?.access_token) {
        await fetchProfile(data.session.access_token, data.user);
      }

      toast.success('Account created successfully!');
      return true;
    } catch (err) {
      console.error('Registration error:', err);
      toast.error('Registration failed.');
      return false;
    }
  };

  // Login with email OR username
  const login = async ({ emailOrUsername, password }) => {
    try {
      let email = emailOrUsername.trim();

      // Auto-detect: if no '@', treat as username and resolve to email
      if (!email.includes('@')) {
        const { data: profile, error: profileErr } = await supabase
          .from('profiles')
          .select('id, username')
          .eq('username', email)
          .maybeSingle();

        if (profileErr || !profile) {
          toast.error('Username not found. Please check your username or use your email.');
          return false;
        }

        // Resolve user email from Supabase auth via backend
        try {
          const res = await API.post('/auth/resolve-email', { userId: profile.id });
          if (res.data?.email) {
            email = res.data.email;
          } else {
            toast.error('Could not resolve account. Please use your email to sign in.');
            return false;
          }
        } catch {
          toast.error('Could not resolve account. Please use your email to sign in.');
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

      toast.success('Welcome back!');
      return true;
    } catch (err) {
      console.error('Login error:', err);
      toast.error('Login failed. Please try again.');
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
      toast.error('Google Sign-In failed.');
      return false;
    }
  };

  // Logout
  const logout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('worksphere_active_company_id');
    setUser(null);
    setSession(null);
    setCompanies([]);
    setActiveCompany(null);
    toast.success('Logged out.');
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

  const isSuperAdmin = user?.system_role === 'SUPER_ADMIN' || user?.email === 'shaikhtaha10102006@gmail.com';

  // Manual refresh of unread notification count (called by NotificationCenter)
  const refreshNotifCount = async () => {
    if (!session?.access_token) return;
    try {
      const nr = await API.get('/notifications?unreadOnly=true');
      const count = nr.data?.notifications?.length ?? 0;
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
        activeCompany,
        loading,
        userRole,
        isSuperAdmin,
        unreadNotifications,
        login,
        loginWithGoogle,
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