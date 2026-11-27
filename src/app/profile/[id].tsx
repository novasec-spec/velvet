import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { confirmAsync, toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { PostCard } from '@/components/post-card';
import { ReportSheet } from '@/components/report-sheet';
import { Button, Chip, Empty, Header, Icon, IconButton, Loading, Pill, PremiumBadge, Screen, Section, T, VerifiedBadge } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { ageFrom, distanceLabel, errMsg, genderLabel, heightLabel, intentionLabel, isAvailable, isOnline, isPremium, isVerified, showsOnline, timeAgo } from '@/lib/format';
import { fetchLikedSet, fetchPosts } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { colors, MAX_WIDTH, radius, space } from '@/lib/theme';
import type { Post, PrivatePhoto, Profile } from '@/lib/types';

export default function ProfileView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { me, uid } = useMe();
  const { width } = useWindowDimensions();
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [posts, setPosts] = useState<Post[]>([]);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [myLike, setMyLike] = useState<string | null>(null);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [albumCount, setAlbumCount] = useState(0);
  const [album, setAlbum] = useState<PrivatePhoto[] | null>(null); // null = no access
  const isMe = id === uid;
  const photoW = Math.min(width, MAX_WIDTH) - space.lg * 2;

  const load = useCallback(async () => {
    const { data } = await supabase.from('vl_profiles').select('*').eq('id', id).maybeSingle();
    setP((data as Profile) ?? null);
    if (!data) return;
    const ps = await fetchPosts({ authorId: id, limit: 30 }).catch(() => []);
    setPosts(ps);
    setLiked(await fetchLikedSet(uid, ps.map((x) => x.id)));
    // v2 extras: album, distance, view tracking
    const [{ data: ac }, { data: ph }] = await Promise.all([
      supabase.rpc('vl_album_count', { p_owner: id }),
      supabase.from('vl_private_photos').select('*').eq('owner_id', id).order('created_at', { ascending: false }),
    ]);
    setAlbumCount((ac as number) ?? 0);
    setAlbum(isMe || (ph && ph.length) ? ((ph as PrivatePhoto[]) ?? []) : null);
    if (!isMe) {
      supabase.rpc('vl_record_view', { p_target: id }).then(() => undefined);
      if ((data as Profile).show_distance !== false) {
        supabase.rpc('vl_distance_km', { a: uid, b: id }).then(({ data: d }) => setDistance((d as number | null) ?? null));
      }
      const { data: l } = await supabase.from('vl_likes').select('kind').eq('liker_id', uid).eq('likee_id', id).maybeSingle();
      setMyLike((l as { kind: string } | null)?.kind ?? null);
      const a = uid < id ? uid : id;
      const b = uid < id ? id : uid;
      const { data: m } = await supabase.from('vl_matches').select('id').eq('user_a', a).eq('user_b', b).maybeSingle();
      setMatchId((m as { id: string } | null)?.id ?? null);
    }
  }, [id, uid, isMe]);

  useEffect(() => {
    load();
  }, [load]);

  async function like() {
    const { error } = await supabase.from('vl_likes').upsert({ liker_id: uid, likee_id: id, kind: 'like' });
    if (error) {
      toast(errMsg(error), 'error');
      if (errMsg(error).includes('Premium')) router.push('/premium');
      return;
    }
    setMyLike('like');
    load();
  }

  async function message() {
    if (matchId) return router.push(`/chat/${matchId}`);
    if (!isPremium(me)) return router.push('/premium');
    const { data, error } = await supabase.rpc('vl_start_direct_chat', { target: id });
    if (error) return toast(errMsg(error), 'error');
    router.push(`/chat/${data}`);
  }

  async function block() {
    if (!p || !(await confirmAsync(`Block ${p.display_name}?`, "They won't see you or be able to contact you.", 'Block', true))) return;
    const { error } = await supabase.from('vl_blocks').insert({ blocker_id: uid, blocked_id: id });
    if (error) return toast(errMsg(error), 'error');
    toast('Blocked', 'ok');
    router.back();
  }

  if (p === undefined) return <Loading />;

  return (
    <Screen>
      <Header
        left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />}
        right={isMe ? <IconButton name="create" onPress={() => router.push('/edit-profile')} label="Edit" /> : <IconButton name="flag" onPress={() => setReporting(true)} label="Report" />}
      />
      {p === null ? (
        <Empty icon="person" title="Profile unavailable" body="This person may have left, been removed, or blocked you." />
      ) : (
        <>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width: photoW, alignSelf: 'center' }}>
            {(p.photo_paths.length ? p.photo_paths : p.avatar_path ? [p.avatar_path] : []).map((ph) => (
              <MediaImage key={ph} path={ph} style={{ width: photoW, height: photoW * 1.25, borderRadius: radius.lg }} />
            ))}
          </ScrollView>

          <View style={{ marginTop: space.lg, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="h1" style={{ flexShrink: 1 }}>{p.display_name}, {ageFrom(p.birthdate)}</T>
              {isVerified(p) ? <VerifiedBadge size={22} /> : null}
              {isPremium(p) ? <PremiumBadge size={18} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {isAvailable(p) ? <Pill label="Available now" icon="flash" color={colors.gold} bg={colors.goldSoft} /> : null}
              {p.show_online !== false ? (
                <Pill label={isOnline(p.last_active_at) ? 'Online now' : `Active ${timeAgo(p.last_active_at)} ago`} color={showsOnline(p) ? colors.success : colors.muted} icon="ellipse" />
              ) : null}
              {distanceLabel(distance) ? <Pill label={distanceLabel(distance)!} icon="navigate" /> : null}
              {p.pronouns ? <Pill label={p.pronouns} /> : null}
              {p.city ? <Pill label={p.city} icon="location" /> : null}
              <Pill label={genderLabel(p.gender)} />
              {isVerified(p) ? <Pill label="ID verified" icon="shield-checkmark" color={colors.violet} bg={colors.violetSoft} /> : null}
            </View>
          </View>

          {!isMe ? (
            <View style={styles.actions}>
              {matchId ? (
                <Button title="Message" icon="chatbubble" onPress={message} style={{ flex: 1 }} />
              ) : (
                <>
                  <Button
                    title={myLike && myLike !== 'pass' ? 'Liked' : 'Like'}
                    icon="heart"
                    onPress={like}
                    disabled={!!myLike && myLike !== 'pass'}
                    style={{ flex: 1 }}
                  />
                  <Button title="Message" icon={isPremium(me) ? 'chatbubble' : 'diamond'} kind="secondary" onPress={message} style={{ flex: 1 }} />
                </>
              )}
            </View>
          ) : null}

          {p.bio ? (
            <Section title="About">
              <T>{p.bio}</T>
            </Section>
          ) : null}
          {p.prompts?.length ? (
            <View style={{ gap: space.sm, marginTop: space.lg }}>
              {p.prompts.map((q) => (
                <View key={q.q} style={styles.prompt}>
                  <T variant="small" style={{ color: colors.accent, fontWeight: '700' }}>{q.q}</T>
                  <T variant="h3" style={{ fontWeight: '600' }}>{q.a}</T>
                </View>
              ))}
            </View>
          ) : null}
          {detailRows(p).length ? (
            <Section title="Details">
              <View style={styles.details}>
                {detailRows(p).map((d) => (
                  <View key={d.label} style={styles.detail}>
                    <T variant="small">{d.label}</T>
                    <T style={{ fontWeight: '600' }}>{d.value}</T>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}
          {albumCount > 0 || isMe ? (
            <Section title={`Private album · ${albumCount}`}>
              {album && album.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {album.map((ph) => (
                    <MediaImage key={ph.id} path={ph.path} explicit={ph.is_explicit && !isMe} style={{ width: 110, height: 140, borderRadius: radius.md }} />
                  ))}
                </ScrollView>
              ) : isMe ? (
                <Button kind="secondary" icon="lock-closed" title="Manage my private album" onPress={() => router.push('/album')} />
              ) : (
                <View style={styles.locked}>
                  <Icon name="lock-closed" size={20} color={colors.violet} />
                  <T variant="small" style={{ flex: 1, color: colors.text }}>
                    {matchId ? 'Locked. Ask them to share it with you.' : 'Locked. Match first, then ask to see it.'}
                  </T>
                  {matchId ? (
                    <Button
                      small
                      kind="secondary"
                      title="Ask"
                      onPress={async () => {
                        const { error } = await supabase.rpc('vl_request_album', { p_owner: p.id });
                        toast(error ? errMsg(error) : 'Request sent', error ? 'error' : 'ok');
                      }}
                    />
                  ) : null}
                </View>
              )}
            </Section>
          ) : null}
          {p.intentions.length ? (
            <Section title="Here for">
              <View style={styles.wrap}>
                {p.intentions.map((x) => <Chip key={x} label={intentionLabel(x)} selected />)}
              </View>
            </Section>
          ) : null}
          {p.interests.length ? (
            <Section title="Interests">
              <View style={styles.wrap}>
                {p.interests.map((x) => <Chip key={x} label={x} />)}
              </View>
            </Section>
          ) : null}
          {p.looking_for.length ? (
            <Section title="Interested in">
              <T variant="muted">{p.looking_for.map(genderLabel).join(', ')}</T>
            </Section>
          ) : null}

          <Section title={`Posts · ${posts.length}`}>
            {posts.length ? (
              <View style={{ gap: space.md }}>
                {posts.map((x) => (
                  <PostCard key={x.id} post={{ ...x, author: x.author ?? p }} liked={liked.has(x.id)} onDeleted={(pid) => setPosts((cur) => cur.filter((y) => y.id !== pid))} />
                ))}
              </View>
            ) : (
              <T variant="muted">No posts you can see yet.</T>
            )}
          </Section>

          {!isMe ? (
            <View style={{ marginTop: space.xl, gap: space.sm }}>
              <Button title={`Block ${p.display_name}`} kind="danger" icon="ban" onPress={block} />
            </View>
          ) : null}
          <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="profile" targetId={p.id} targetUserId={p.id} />
        </>
      )}
    </Screen>
  );
}

function detailRows(p: Profile) {
  const rows: { label: string; value: string }[] = [];
  const h = heightLabel(p.height_cm);
  if (h) rows.push({ label: 'Height', value: h });
  if (p.body_type) rows.push({ label: 'Body type', value: p.body_type });
  if (p.relationship_status) rows.push({ label: 'Relationship', value: p.relationship_status });
  if (p.languages?.length) rows.push({ label: 'Languages', value: p.languages.join(', ') });
  if (p.drinking) rows.push({ label: 'Drinks', value: p.drinking });
  if (p.smoking) rows.push({ label: 'Smokes', value: p.smoking });
  return rows;
}

const styles = StyleSheet.create({
  prompt: { gap: 4, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detail: { minWidth: '47%', flexGrow: 1, gap: 2, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: space.md, borderRadius: radius.md, backgroundColor: colors.violetSoft },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
