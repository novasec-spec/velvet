import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { Avatar, IconButton, T } from '@/components/ui';

import { useAuth } from './auth';
import { errMsg } from './format';
import { supabase } from './supabase';
import { colors, radius, space } from './theme';
import type { Call, Profile } from './types';

interface CallsCtx {
  startCall: (matchId: string, otherId: string) => Promise<void>;
}
const Ctx = createContext<CallsCtx | null>(null);

export function CallsProvider({ children }: { children: ReactNode }) {
  const { userId, profile } = useAuth();
  const router = useRouter();
  const [incoming, setIncoming] = useState<{ call: Call; from: Profile | null } | null>(null);
  const incomingRef = useRef(incoming);
  useEffect(() => {
    incomingRef.current = incoming;
  }, [incoming]);

  useEffect(() => {
    if (!userId || !profile) return;
    const ch = supabase
      .channel(`vl-incoming-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'vl_calls', filter: `callee_id=eq.${userId}` },
        async (payload) => {
          const call = payload.new as Call;
          if (call.status !== 'ringing' || Date.now() - new Date(call.created_at).getTime() > 60_000) return;
          const { data } = await supabase.from('vl_profiles').select('*').eq('id', call.caller_id).maybeSingle();
          setIncoming({ call, from: (data as Profile) ?? null });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'vl_calls', filter: `callee_id=eq.${userId}` },
        (payload) => {
          const call = payload.new as Call;
          if (incomingRef.current?.call.id === call.id && call.status !== 'ringing') setIncoming(null);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, !!profile]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-dismiss the ring after 45s.
  useEffect(() => {
    if (!incoming) return;
    const t = setTimeout(() => setIncoming(null), 45_000);
    return () => clearTimeout(t);
  }, [incoming]);

  const startCall = useCallback(
    async (matchId: string, otherId: string) => {
      if (!userId) return;
      try {
        const { data, error } = await supabase
          .from('vl_calls')
          .insert({ match_id: matchId, caller_id: userId, callee_id: otherId })
          .select('*')
          .single();
        if (error) throw error;
        router.push(`/call/${(data as Call).id}`);
      } catch (e) {
        toast(errMsg(e), 'error');
      }
    },
    [userId, router],
  );

  async function answer(accept: boolean) {
    const cur = incoming;
    setIncoming(null);
    if (!cur) return;
    const { error } = await supabase.from('vl_calls').update({ status: accept ? 'accepted' : 'declined' }).eq('id', cur.call.id);
    if (error) return toast(errMsg(error), 'error');
    if (accept) router.push(`/call/${cur.call.id}`);
  }

  return (
    <Ctx.Provider value={{ startCall }}>
      {children}
      <Modal visible={!!incoming} transparent animationType="fade" onRequestClose={() => answer(false)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Avatar path={incoming?.from?.avatar_path} size={96} />
            <T variant="h2" style={{ marginTop: space.md }}>{incoming?.from?.display_name ?? 'Someone'}</T>
            <T variant="muted">Incoming video call</T>
            <View style={styles.actions}>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <IconButton name="close" bg={colors.danger} color="#fff" size={28} label="Decline" onPress={() => answer(false)} />
                <T variant="small">Decline</T>
              </View>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <IconButton name="videocam" bg={colors.success} color="#fff" size={26} label="Accept" onPress={() => answer(true)} />
                <T variant="small">Accept</T>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Ctx.Provider>
  );
}

export function useCalls() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCalls must be inside CallsProvider');
  return c;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actions: { flexDirection: 'row', gap: 64, marginTop: space.xl },
});
