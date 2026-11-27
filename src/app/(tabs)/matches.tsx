import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { Avatar, Button, Empty, Header, Icon, Loading, Screen, T, VerifiedBadge } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { ageFrom, errMsg, isOnline, isPremium, isVerified, timeAgo } from '@/lib/format';
import { fetchConversations, type Conversation } from '@/lib/matches';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function Matches() {
  const router = useRouter();
  const { me, uid } = useMe();
  const premium = isPremium(me);
  const [convos, setConvos] = useState<Conversation[] | null>(null);
  const [likers, setLikers] = useState<Profile[]>([]);
  const [likeCount, setLikeCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const cs = await fetchConversations(uid);
      setConvos(cs);
      const { data: cnt } = await supabase.rpc('vl_likes_received_count');
      setLikeCount((cnt as number) ?? 0);
      if (premium) {
        const { data } = await supabase
          .from('vl_likes')
          .select('liker:vl_profiles!vl_likes_liker_id_fkey(*)')
          .eq('likee_id', uid)
          .neq('kind', 'pass')
          .order('created_at', { ascending: false })
          .limit(40);
        const matchedIds = new Set(cs.map((c) => c.other?.id));
        setLikers(
          ((data ?? []) as unknown as { liker: Profile | null }[])
            .map((r) => r.liker)
            .filter((p): p is Profile => !!p && !matchedIds.has(p.id)),
        );
      }
    } catch (e) {
      toast(errMsg(e), 'error');
      setConvos([]);
    }
  }, [uid, premium]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Live updates: new matches and new messages
  useEffect(() => {
    const ch = supabase
      .channel(`vl-convos-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vl_matches' }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vl_messages' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid, load]);

  const fresh = convos?.filter((c) => !c.last) ?? [];
  const threads = convos?.filter((c) => c.last) ?? [];

  return (
    <Screen scroll={false}>
      <Header title="Chats" />
      {convos === null ? (
        <Loading />
      ) : (
        <FlatList
          data={threads}
          keyExtractor={(c) => c.match.id}
          contentContainerStyle={{ paddingBottom: 40, gap: 4 }}
          ListHeaderComponent={
            <View style={{ gap: space.lg, marginBottom: space.lg }}>
              {likeCount > 0 ? (
                <View style={{ gap: space.sm }}>
                  <T variant="label">Likes you · {likeCount}</T>
                  {premium ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                      {likers.map((p) => (
                        <Pressable key={p.id} onPress={() => router.push(`/profile/${p.id}`)} style={styles.likeCard}>
                          {p.avatar_path ? <MediaImage path={p.avatar_path} style={StyleSheet.absoluteFill} /> : null}
                          <View style={styles.likeName}>
                            <T variant="small" style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>
                              {p.display_name}, {ageFrom(p.birthdate)}
                            </T>
                          </View>
                        </Pressable>
                      ))}
                    </ScrollView>
                  ) : (
                    <Pressable onPress={() => router.push('/premium')} style={styles.lockedLikes}>
                      <Icon name="lock-closed" size={22} color={colors.gold} />
                      <View style={{ flex: 1 }}>
                        <T style={{ fontWeight: '700' }}>{likeCount} {likeCount === 1 ? 'person likes' : 'people like'} you</T>
                        <T variant="small">Go Premium to see who and match instantly.</T>
                      </View>
                      <Icon name="chevron-forward" size={18} color={colors.gold} />
                    </Pressable>
                  )}
                </View>
              ) : null}

              {fresh.length ? (
                <View style={{ gap: space.sm }}>
                  <T variant="label">New matches</T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                    {fresh.map((c) => (
                      <Pressable key={c.match.id} onPress={() => router.push(`/chat/${c.match.id}`)} style={{ alignItems: 'center', gap: 6, width: 72 }}>
                        <Avatar path={c.other?.avatar_path} size={64} online={isOnline(c.other?.last_active_at)} />
                        <T variant="small" numberOfLines={1}>{c.other?.display_name}</T>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
              {threads.length ? <T variant="label">Messages</T> : null}
            </View>
          }
          renderItem={({ item: c }) => (
            <Pressable onPress={() => router.push(`/chat/${c.match.id}`)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}>
              <Avatar path={c.other?.avatar_path} size={54} online={isOnline(c.other?.last_active_at)} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <T style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>{c.other?.display_name}</T>
                  {isVerified(c.other) ? <VerifiedBadge size={14} /> : null}
                </View>
                <T variant="small" numberOfLines={1} color={c.unread ? colors.text : undefined}>
                  {c.last?.sender_id === uid ? 'You: ' : ''}
                  {c.last?.kind === 'image' ? 'Photo' : c.last?.kind === 'call' ? c.last.body || 'Video call' : c.last?.body}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <T variant="small">{c.last ? timeAgo(c.last.created_at) : ''}</T>
                {c.unread ? (
                  <View style={styles.unread}>
                    <T variant="small" style={{ color: '#fff', fontWeight: '800' }}>{c.unread}</T>
                  </View>
                ) : null}
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            !fresh.length ? (
              <Empty
                icon="chatbubbles"
                title="No chats yet"
                body="Like people in Discover. When they like you back, you can chat and video call."
                action={<Button title="Start discovering" onPress={() => router.push('/discover')} />}
              />
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: radius.md },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  likeCard: { width: 96, height: 128, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 1.5, borderColor: colors.gold },
  likeName: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 6, backgroundColor: 'rgba(0,0,0,0.5)' },
  lockedLikes: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, borderRadius: radius.md, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: 'rgba(245,185,66,0.35)' },
});
