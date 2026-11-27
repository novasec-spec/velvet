import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BellButton } from '@/components/bell-button';
import { DiscoverFilters } from '@/components/discover-filters';
import { toast } from '@/components/feedback';
import { GettingStarted, inviteFriends } from '@/components/getting-started';
import { ProfileCard } from '@/components/profile-card';
import { Avatar, Banner, Button, Header, Icon, IconButton, Loading, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isAvailable, isPremium } from '@/lib/format';
import { hasLocation as fetchHasLocation, shareApproxLocation } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { DiscoverPrefs, DiscoverRow, Profile } from '@/lib/types';

export default function Discover() {
  const router = useRouter();
  const { me, uid, updateProfile, refreshProfile } = useMe();
  const [stack, setStack] = useState<DiscoverRow[] | null>(null);
  const [prefs, setPrefs] = useState<DiscoverPrefs>(() => ({ genders: me?.looking_for ?? [], ...(me?.discover_prefs ?? {}) }));
  const [showFilter, setShowFilter] = useState(false);
  const [matched, setMatched] = useState<{ profile: Profile; matchId: string } | null>(null);
  const [likesYou, setLikesYou] = useState(0);
  const [busy, setBusy] = useState(false);
  const [locOn, setLocOn] = useState(false);
  const premium = isPremium(me);

  useEffect(() => {
    fetchHasLocation(uid).then((d) => setLocOn(!!d));
  }, [uid]);

  const load = useCallback(async () => {
    setStack(null);
    const v2 = await supabase.rpc('vl_discover2', {
      p_genders: prefs.genders?.length ? prefs.genders : null,
      p_age_min: prefs.age_min ?? 18,
      p_age_max: prefs.age_max ?? 99,
      p_max_km: locOn ? (prefs.max_km ?? null) : null,
      p_verified_only: !!prefs.verified_only,
      p_online_only: !!prefs.online_only,
      p_available_only: !!prefs.available_only,
      p_limit: 30,
    });
    let rows: DiscoverRow[] = [];
    if (v2.error) {
      // fallback to the original v1 discover
      const v1 = await supabase.rpc('vl_discover', { p_genders: prefs.genders?.length ? prefs.genders : null, p_limit: 30 });
      if (v1.error) toast(errMsg(v1.error), 'error');
      rows = ((v1.data as Profile[]) ?? []).map((p) => ({ profile: p, distance_km: null }));
    } else {
      rows = (v2.data as DiscoverRow[]) ?? [];
    }
    const cnt = await supabase.rpc('vl_likes_received_count');
    setStack(rows);
    setLikesYou((cnt.data as number) ?? 0);
  }, [prefs, locOn]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const top = stack?.[0];

  async function act(kind: 'like' | 'super' | 'pass') {
    if (!top || busy) return;
    const target = top.profile;
    setBusy(true);
    try {
      const { error } = await supabase.from('vl_likes').upsert({ liker_id: uid, likee_id: target.id, kind });
      if (error) throw error;
      if (kind !== 'pass') {
        const a = uid < target.id ? uid : target.id;
        const b = uid < target.id ? target.id : uid;
        const { data: m } = await supabase.from('vl_matches').select('id').eq('user_a', a).eq('user_b', b).maybeSingle();
        if (m) setMatched({ profile: target, matchId: m.id });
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
    const { data, error } = await supabase.rpc('vl_start_direct_chat', { target: top.profile.id });
    if (error) return toast(errMsg(error), 'error');
    router.push(`/chat/${data}`);
  }

  async function applyFilters(p: DiscoverPrefs) {
    setShowFilter(false);
    setPrefs(p);
    updateProfile({ discover_prefs: p }).catch(() => undefined);
  }

  async function enableLocation() {
    try {
      const ok = await shareApproxLocation(uid);
      if (ok) {
        setLocOn(true);
        toast('Location on. Distances use an approximate (~1 km) position.', 'ok');
      } else toast('Location permission was denied.', 'info');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  }

  async function toggleAvailable() {
    const { error } = await supabase.rpc('vl_set_available', { p_hours: isAvailable(me) ? 0 : 3 });
    if (error) return toast(errMsg(error), 'error');
    await refreshProfile();
    toast(isAvailable(me) ? 'You are no longer marked as available' : "You're available for the next 3 hours", 'ok');
  }

  // Gender prefs that just mirror "Interested in" are the default, not an extra filter.
  const sameAsDefault =
    (prefs.genders ?? []).length === (me?.looking_for ?? []).length && (prefs.genders ?? []).every((g) => me?.looking_for?.includes(g));
  const activeFilters =
    (prefs.genders?.length && !sameAsDefault ? 1 : 0) +
    (prefs.age_min && prefs.age_min > 18 ? 1 : 0) +
    (prefs.age_max && prefs.age_max < 99 ? 1 : 0) +
    (prefs.max_km ? 1 : 0) +
    (prefs.verified_only ? 1 : 0) +
    (prefs.online_only ? 1 : 0) +
    (prefs.available_only ? 1 : 0);

  return (
    <Screen scroll={false}>
      <Header
        left={
          <Pressable onPress={() => router.push('/me')} accessibilityLabel="My profile">
            <Avatar path={me?.avatar_path} size={40} />
          </Pressable>
        }
        title="Discover"
        right={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <BellButton />
            <View>
              <IconButton name="options" onPress={() => setShowFilter(true)} label="Filters" />
              {activeFilters ? (
                <View style={styles.dot}>
                  <T style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{activeFilters}</T>
                </View>
              ) : null}
            </View>
          </View>
        }
      />

      <View style={styles.quickRow}>
        <Pressable onPress={toggleAvailable} style={[styles.quick, isAvailable(me) && { backgroundColor: colors.goldSoft, borderColor: colors.gold }]}>
          <Icon name="flash" size={14} color={isAvailable(me) ? colors.gold : colors.muted} />
          <T variant="small" style={{ color: isAvailable(me) ? colors.gold : colors.muted, fontWeight: '700' }}>
            {isAvailable(me) ? 'Available now' : 'Free tonight?'}
          </T>
        </Pressable>
        <Pressable onPress={() => router.push(premium ? '/likes' : '/premium')} style={styles.quick}>
          <Icon name="heart" size={14} color={colors.accent} />
          <T variant="small" style={{ fontWeight: '700' }}>Likes {likesYou ? `· ${likesYou}` : ''}</T>
        </Pressable>
        <Pressable onPress={() => router.push('/views')} style={styles.quick}>
          <Icon name="eye" size={14} color={colors.violet} />
          <T variant="small" style={{ fontWeight: '700' }}>Viewed me</T>
        </Pressable>
        {!premium ? (
          <Pressable onPress={() => router.push('/premium')} style={[styles.quick, { borderColor: 'rgba(245,185,66,0.4)' }]}>
            <Icon name="diamond" size={14} color={colors.gold} />
            <T variant="small" style={{ color: colors.gold, fontWeight: '700' }}>Premium</T>
          </Pressable>
        ) : null}
      </View>

      {likesYou > 0 && !premium ? (
        <View style={{ marginBottom: space.sm }}>
          <Banner
            icon="heart"
            tone="gold"
            text={`${likesYou} ${likesYou === 1 ? 'person likes' : 'people like'} you. Go Premium to see who.`}
            action={<Button small kind="gold" title="Unlock" onPress={() => router.push('/premium')} />}
          />
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        {stack === null ? (
          <Loading />
        ) : !top ? (
          <ScrollView contentContainerStyle={{ gap: space.md, paddingBottom: space.xl }}>
            <View style={styles.early}>
              <Icon name="sparkles" size={26} color={colors.accent} />
              <T variant="h2" style={{ textAlign: 'center' }}>{activeFilters ? 'No one matches your filters' : "You're early!"}</T>
              <T variant="muted" style={{ textAlign: 'center' }}>
                {activeFilters
                  ? 'Try widening your filters, or check back soon.'
                  : "There's nobody new to show right now. Finish these and you'll be at the top of Discover when people arrive."}
              </T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                {activeFilters ? <Button small kind="secondary" icon="options" title="Edit filters" onPress={() => setShowFilter(true)} /> : null}
                <Button small kind="secondary" icon="refresh" title="Refresh" onPress={load} />
                <Button small kind="secondary" icon="images" title="Browse feed" onPress={() => router.push('/feed')} />
                <Button small kind="secondary" icon="share-social" title="Invite" onPress={inviteFriends} />
              </View>
            </View>
            <T variant="label">Get started</T>
            <GettingStarted />
          </ScrollView>
        ) : (
          <ProfileCard key={top.profile.id} p={top.profile} distanceKm={top.distance_km} onOpen={() => router.push(`/profile/${top.profile.id}`)} />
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

      <DiscoverFilters
        visible={showFilter}
        prefs={prefs}
        hasLocation={locOn}
        onEnableLocation={enableLocation}
        onClose={() => setShowFilter(false)}
        onApply={applyFilters}
      />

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
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.md },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  dot: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  early: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
