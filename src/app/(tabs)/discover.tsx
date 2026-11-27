import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { ProfileCard } from '@/components/profile-card';
import { Avatar, Banner, Button, ChipGroup, Empty, Header, IconButton, Loading, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, GENDERS, isPremium } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { Gender, Profile } from '@/lib/types';

export default function Discover() {
  const router = useRouter();
  const { me, uid } = useMe();
  const [stack, setStack] = useState<Profile[] | null>(null);
  const [filter, setFilter] = useState<Gender[]>(me?.looking_for ?? []);
  const [showFilter, setShowFilter] = useState(false);
  const [matched, setMatched] = useState<{ profile: Profile; matchId: string } | null>(null);
  const [likesYou, setLikesYou] = useState(0);
  const [busy, setBusy] = useState(false);
  const premium = isPremium(me);

  const load = useCallback(async () => {
    setStack(null);
    const [{ data, error }, cnt] = await Promise.all([
      supabase.rpc('vl_discover', { p_genders: filter.length ? filter : null, p_limit: 30 }),
      supabase.rpc('vl_likes_received_count'),
    ]);
    if (error) toast(errMsg(error), 'error');
    setStack((data as Profile[]) ?? []);
    setLikesYou((cnt.data as number) ?? 0);
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const top = stack?.[0];

  async function act(kind: 'like' | 'super' | 'pass') {
    if (!top || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('vl_likes').upsert({ liker_id: uid, likee_id: top.id, kind });
      if (error) throw error;
      if (kind !== 'pass') {
        const a = uid < top.id ? uid : top.id;
        const b = uid < top.id ? top.id : uid;
        const { data: m } = await supabase.from('vl_matches').select('id').eq('user_a', a).eq('user_b', b).maybeSingle();
        if (m) setMatched({ profile: top, matchId: m.id });
      }
      setStack((s) => (s ? s.slice(1) : s));
    } catch (e) {
      const msg = errMsg(e);
      toast(msg, 'error');
      if (msg.includes('Premium')) router.push('/premium');
    } finally {
      setBusy(false);
    }
  }

  async function directMessage() {
    if (!top) return;
    if (!premium) return router.push('/premium');
    const { data, error } = await supabase.rpc('vl_start_direct_chat', { target: top.id });
    if (error) return toast(errMsg(error), 'error');
    router.push(`/chat/${data}`);
  }

  return (
    <Screen scroll={false}>
      <Header
        left={<IconButton name="options" onPress={() => setShowFilter(true)} label="Filters" />}
        title="Discover"
        right={<IconButton name="diamond" color={colors.gold} onPress={() => router.push('/premium')} label="Premium" />}
      />

      {likesYou > 0 ? (
        <View style={{ marginBottom: space.sm }}>
          <Banner
            icon="heart"
            tone="gold"
            text={premium ? `${likesYou} ${likesYou === 1 ? 'person likes' : 'people like'} you. See them in Chats.` : `${likesYou} ${likesYou === 1 ? 'person likes' : 'people like'} you. Go Premium to see who.`}
            action={<Button small kind={premium ? 'secondary' : 'gold'} title={premium ? 'View' : 'Unlock'} onPress={() => router.push(premium ? '/matches' : '/premium')} />}
          />
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        {stack === null ? (
          <Loading />
        ) : !top ? (
          <Empty
            icon="sparkles"
            title="You're all caught up"
            body="No new people right now. Widen your filters or check back soon."
            action={<Button title="Refresh" kind="secondary" icon="refresh" onPress={load} />}
          />
        ) : (
          <ProfileCard key={top.id} p={top} onOpen={() => router.push(`/profile/${top.id}`)} />
        )}
      </View>

      {top ? (
        <View style={styles.actions}>
          <IconButton name="close" size={30} color={colors.danger} bg={colors.surface2} onPress={() => act('pass')} label="Pass" disabled={busy} />
          <IconButton name="star" size={24} color={colors.gold} bg={colors.surface2} onPress={() => (premium ? act('super') : router.push('/premium'))} label="Super like" disabled={busy} />
          <IconButton name="heart" size={32} color="#fff" bg={colors.accent} onPress={() => act('like')} label="Like" disabled={busy} />
          <IconButton name="chatbubble-ellipses" size={22} color={colors.violet} bg={colors.surface2} onPress={directMessage} label="Message" disabled={busy} />
        </View>
      ) : null}

      <Modal visible={showFilter} transparent animationType="fade" onRequestClose={() => setShowFilter(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <T variant="h2">Show me</T>
            <ChipGroup options={GENDERS} value={filter} onChange={setFilter} multi />
            <T variant="small">Leave empty to see everyone.</T>
            <Button title="Apply" onPress={() => setShowFilter(false)} />
          </View>
        </View>
      </Modal>

      <Modal visible={!!matched} transparent animationType="fade" onRequestClose={() => setMatched(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.modal, { alignItems: 'center' }]}>
            <T variant="h1" color={colors.accent}>It's a match!</T>
            <View style={{ flexDirection: 'row', marginVertical: space.md }}>
              <Avatar path={me?.avatar_path} size={88} />
              <View style={{ marginLeft: -18 }}>
                <Avatar path={matched?.profile.avatar_path} size={88} />
              </View>
            </View>
            <T variant="muted" style={{ textAlign: 'center' }}>
              You and {matched?.profile.display_name} like each other.
            </T>
            <Button
              title="Send a message"
              icon="chatbubble"
              style={{ alignSelf: 'stretch' }}
              onPress={() => {
                const id = matched?.matchId;
                setMatched(null);
                if (id) router.push(`/chat/${id}`);
              }}
            />
            <Button title="Keep browsing" kind="ghost" onPress={() => setMatched(null)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18, paddingVertical: space.lg },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  modal: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xl, gap: space.md, borderWidth: 1, borderColor: colors.border },
});
