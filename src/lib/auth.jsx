/**
 * Authentication for CryptoShield.
 *
 * When Supabase is configured (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY), all
 * authentication goes through Supabase Auth: registration, email/password login,
 * logout, forgot password, password reset and session persistence. Passwords are
 * never handled or stored by this app.
 *
 * When Supabase is not configured the app keeps working with its own local
 * cookie-session accounts, so no existing feature breaks.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setAccessToken } from './api.js';
import { getSupabase, loadSupabaseConfig } from './supabase.js';
import { ensureProfile, recordLog } from './cloud.js';

const AuthContext = createContext(null);

function fromSupabase(user) {
  if (!user) return null;
  const meta = user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};
  const email = user.email || '';
  return {
    id: user.id,
    email,
    name: String(meta.full_name || meta.name || (email ? email.split('@')[0] : 'Account')).slice(0, 60),
    createdAt: user.created_at || null,
    lastSignInAt: user.last_sign_in_at || null,
    emailConfirmed: Boolean(user.email_confirmed_at || user.confirmed_at),
    provider: user.app_metadata?.provider || 'email',
    source: 'supabase',
  };
}

function fromLocal(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || '',
    name: user.name || user.email || 'Account',
    createdAt: user.createdAt || null,
    lastSignInAt: null,
    emailConfirmed: true,
    provider: 'local',
    source: 'local',
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState('local');
  const [recovery, setRecovery] = useState(false);
  const supabaseRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = null;

    (async () => {
      const config = await loadSupabaseConfig();
      if (cancelled) return;

      if (!config.configured) {
        try {
          const data = await api.me();
          if (!cancelled) setUser(fromLocal(data.user));
        } catch {
          if (!cancelled) setUser(null);
        }
        if (!cancelled) {
          setMode('local');
          setReady(true);
        }
        return;
      }

      const supabase = await getSupabase();
      if (cancelled) return;
      if (!supabase) {
        setMode('local');
        setReady(true);
        return;
      }

      supabaseRef.current = supabase;
      setMode('supabase');

      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const session = data?.session ?? null;
      setAccessToken(session?.access_token ?? null);
      setUser(fromSupabase(session?.user));
      if (session?.user) ensureProfile(session.user).catch(() => {});
      setReady(true);

      const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
        setAccessToken(nextSession?.access_token ?? null);
        setUser(fromSupabase(nextSession?.user));
        if (nextSession?.user) ensureProfile(nextSession.user).catch(() => {});
        if (event === 'PASSWORD_RECOVERY') setRecovery(true);
        if (event === 'SIGNED_OUT') setRecovery(false);
      });
      unsubscribe = () => listener?.subscription?.unsubscribe();
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async ({ email, password }) => {
      const cleanEmail = String(email || '').trim();
      if (mode === 'supabase') {
        const supabase = await getSupabase();
        const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw new Error(error.message);
        setAccessToken(data.session?.access_token ?? null);
        setUser(fromSupabase(data.user));
        if (data.user) ensureProfile(data.user).catch(() => {});
        if (data.user) {
          void recordLog({
            userId: data.user.id,
            action: 'login',
            detail: `Signed in with ${cleanEmail}`,
            severity: 'success',
            context: { mode: 'supabase' },
          });
        }
        return fromSupabase(data.user);
      }
      const data = await api.login({ email: cleanEmail, password });
      const nextUser = fromLocal(data.user);
      setUser(nextUser);
      return nextUser;
    },
    [mode],
  );

  const signUp = useCallback(
    async ({ name, email, password }) => {
      const cleanEmail = String(email || '').trim();
      if (mode === 'supabase') {
        const supabase = await getSupabase();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: String(name || '').trim() },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });
        if (error) throw new Error(error.message);

        if (data.session) {
          setAccessToken(data.session.access_token);
          setUser(fromSupabase(data.user));
          if (data.user) ensureProfile(data.user).catch(() => {});
          if (data.user) {
            void recordLog({
              userId: data.user.id,
              action: 'register',
              detail: `Account created for ${cleanEmail}`,
              severity: 'success',
              context: { mode: 'supabase' },
            });
          }
          return { user: fromSupabase(data.user), needsConfirmation: false };
        }
        // Email confirmation is enabled in the Supabase project.
        return { user: fromSupabase(data.user), needsConfirmation: true };
      }
      const data = await api.register({ name: String(name || '').trim(), email: cleanEmail, password });
      const nextUser = fromLocal(data.user);
      setUser(nextUser);
      return { user: nextUser, needsConfirmation: false };
    },
    [mode],
  );

  const logout = useCallback(async () => {
    if (mode === 'supabase') {
      const supabase = await getSupabase();
      try {
        // Log the sign-out while the session token still allows the insert.
        if (user?.id) {
          await recordLog({
            userId: user.id,
            action: 'logout',
            detail: 'Signed out',
            context: { mode: 'supabase' },
          });
        }
        await supabase?.auth.signOut();
      } finally {
        setAccessToken(null);
        setUser(null);
        setRecovery(false);
      }
      return;
    }
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, [mode, user]);

  const requestPasswordReset = useCallback(
    async (email) => {
      if (mode !== 'supabase') {
        throw new Error('Password reset email needs Supabase. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables.');
      }
      const supabase = await getSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(String(email || '').trim(), {
        redirectTo: `${window.location.origin}/`,
      });
      if (error) throw new Error(error.message);
      return true;
    },
    [mode],
  );

  const updatePassword = useCallback(
    async (password) => {
      if (mode !== 'supabase') {
        throw new Error('Password reset needs Supabase. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables.');
      }
      const supabase = await getSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(error.message);
      if (user?.id) {
        void recordLog({
          userId: user.id,
          action: 'password_change',
          detail: 'Password updated from a recovery link',
          severity: 'success',
          context: { mode: 'supabase' },
        });
      }
      setRecovery(false);
      return true;
    },
    [mode, user],
  );

  const value = useMemo(
    () => ({
      user,
      ready,
      mode,
      isSupabase: mode === 'supabase',
      recovery,
      signIn,
      signUp,
      logout,
      requestPasswordReset,
      updatePassword,
      // Backwards-compatible aliases used by existing components.
      login: signIn,
      register: signUp,
    }),
    [user, ready, mode, recovery, signIn, signUp, logout, requestPasswordReset, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
