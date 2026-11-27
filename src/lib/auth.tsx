import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { supabase } from './supabase';
import type { Profile } from './types';

interface AuthState {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  profileLoaded: boolean;
  /** Set when the profile couldn't be loaded (e.g. offline), so screens can offer a retry instead of a blank page. */
  profileError: string | null;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setProfileLoaded(true);
      return null;
    }
    const { data, error } = await supabase.from('vl_profiles').select('*').eq('id', userId).maybeSingle();
    if (error) {
      setProfileError(error.message || 'Could not load your profile.');
      setProfileLoaded(true);
      return null;
    }
    setProfileError(null);
    setProfile((data as Profile) ?? null);
    setProfileLoaded(true);
    return (data as Profile) ?? null;
  }, [userId]);

  useEffect(() => {
    setProfileLoaded(false);
    refreshProfile();
  }, [refreshProfile]);

  // Heartbeat for "online now" + keep own profile in sync.
  useEffect(() => {
    if (!userId || !profile) return;
    const beat = () => {
      // PostgREST builders are lazy: without .then() the request never runs.
      supabase
        .from('vl_profiles')
        .update({ last_active_at: new Date().toISOString() })
        .eq('id', userId)
        .then(() => undefined);
    };
    beat();
    const t = setInterval(beat, 2 * 60 * 1000);
    return () => clearInterval(t);
  }, [userId, !!profile]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!userId) return;
      const { data, error } = await supabase.from('vl_profiles').update(patch).eq('id', userId).select('*').single();
      if (error) throw error;
      setProfile(data as Profile);
    },
    [userId],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const value = useMemo(
    () => ({ ready, session, userId, profile, profileLoaded, profileError, refreshProfile, updateProfile, signOut }),
    [ready, session, userId, profile, profileLoaded, profileError, refreshProfile, updateProfile, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** For screens that only render when signed in with a profile. */
export function useMe() {
  const a = useAuth();
  return { ...a, me: a.profile as Profile, uid: a.userId as string };
}
