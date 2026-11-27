import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { supabase } from './supabase';
import type { AppNotification } from './types';

interface Ctx {
  unread: number;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
}
const NotificationsContext = createContext<Ctx>({ unread: 0, refresh: async () => {}, markAllRead: async () => {} });

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { userId, profile } = useAuth();
  const [unread, setUnread] = useState(0);
  const hasProfile = !!profile;

  const refresh = useCallback(async () => {
    if (!userId || !hasProfile) return setUnread(0);
    const { count } = await supabase
      .from('vl_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null);
    setUnread(count ?? 0);
  }, [userId, hasProfile]);

  useEffect(() => {
    refresh();
    if (!userId || !hasProfile) return;
    const ch = supabase
      .channel(`vl-notifs-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vl_notifications', filter: `user_id=eq.${userId}` }, () => refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, hasProfile, refresh]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    await supabase.from('vl_notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null);
    setUnread(0);
  }, [userId]);

  const value = useMemo(() => ({ unread, refresh, markAllRead }), [unread, refresh, markAllRead]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);

export async function fetchNotifications(uid: string): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('vl_notifications')
    .select('*, actor:vl_profiles!vl_notifications_actor_id_fkey(id, display_name, avatar_path)')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as AppNotification[];
}
