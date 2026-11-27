import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { errMsg, isPremium, isVerified, timeAgo } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, MAX_WIDTH, radius, space } from '@/lib/theme';
import type { Post } from '@/lib/types';

import { confirmAsync, toast } from './feedback';
import { MediaImage } from './media-image';
import { ReportSheet } from './report-sheet';
import { Avatar, Icon, Pill, PremiumBadge, T, VerifiedBadge } from './ui';

export function PostCard({ post, liked, onDeleted }: { post: Post; liked?: boolean; onDeleted?: (id: string) => void }) {
  const router = useRouter();
  const { userId } = useAuth();
  const { width } = useWindowDimensions();
  const [isLiked, setLiked] = useState(!!liked);
  const [count, setCount] = useState(post.like_count);
  const [reporting, setReporting] = useState(false);
  const [page, setPage] = useState(0);
  const mine = post.author_id === userId;
  const mediaW = Math.min(width, MAX_WIDTH) - space.lg * 2;

  async function toggleLike() {
    if (!userId) return;
    const next = !isLiked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));
    const q = next
      ? supabase.from('vl_post_likes').insert({ post_id: post.id, user_id: userId })
      : supabase.from('vl_post_likes').delete().eq('post_id', post.id).eq('user_id', userId);
    const { error } = await q;
    if (error) {
      setLiked(!next);
      setCount((c) => c + (next ? -1 : 1));
      toast(errMsg(error), 'error');
    }
  }

  async function remove() {
    if (!(await confirmAsync('Delete post?', 'This removes it for everyone.', 'Delete', true))) return;
    const { error } = await supabase.from('vl_posts').delete().eq('id', post.id);
    if (error) return toast(errMsg(error), 'error');
    if (post.media_paths.length) supabase.storage.from('vl-media').remove(post.media_paths);
    onDeleted?.(post.id);
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable onPress={() => router.push(`/profile/${post.author_id}`)} style={styles.author}>
          <Avatar path={post.author?.avatar_path} size={38} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <T style={{ fontWeight: '700' }} numberOfLines={1}>{post.author?.display_name ?? 'Member'}</T>
              {isVerified(post.author) ? <VerifiedBadge size={14} /> : null}
              {isPremium(post.author) ? <PremiumBadge size={13} /> : null}
            </View>
            <T variant="small">{timeAgo(post.created_at)}</T>
          </View>
        </Pressable>
        {post.visibility !== 'public' ? (
          <Pill
            label={post.visibility === 'premium' ? 'Premium' : 'Matches'}
            icon={post.visibility === 'premium' ? 'diamond' : 'people'}
            color={post.visibility === 'premium' ? colors.gold : colors.violet}
          />
        ) : null}
        {post.is_explicit ? <Pill label="18+" color={colors.accent} bg={colors.accentSoft} /> : null}
        <Pressable onPress={mine ? remove : () => setReporting(true)} hitSlop={10} accessibilityLabel={mine ? 'Delete post' : 'Report post'}>
          <Icon name={mine ? 'trash-outline' : 'flag-outline'} size={18} color={colors.faint} />
        </Pressable>
      </View>

      {post.body ? <T style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>{post.body}</T> : null}

      {post.media_paths.length ? (
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / mediaW))}
            style={{ width: mediaW, alignSelf: 'center' }}>
            {post.media_paths.map((p) => (
              <MediaImage
                key={p}
                path={p}
                explicit={post.is_explicit}
                style={{ width: mediaW, height: mediaW * 1.15, borderRadius: radius.md }}
                onPress={() => router.push(`/post/${post.id}`)}
              />
            ))}
          </ScrollView>
          {post.media_paths.length > 1 ? (
            <View style={styles.dots}>
              {post.media_paths.map((p, i) => (
                <View key={p} style={[styles.dot, i === page && { backgroundColor: colors.accent }]} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable onPress={toggleLike} style={styles.action} accessibilityLabel="Like">
          <Icon name={isLiked ? 'heart' : 'heart-outline'} size={22} color={isLiked ? colors.accent : colors.muted} />
          <T variant="small">{count}</T>
        </Pressable>
        <Pressable onPress={() => router.push(`/post/${post.id}`)} style={styles.action} accessibilityLabel="Comments">
          <Icon name="chatbubble-outline" size={20} color={colors.muted} />
          <T variant="small">{post.comment_count}</T>
        </Pressable>
      </View>

      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="post" targetId={post.id} targetUserId={post.author_id} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingVertical: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, paddingBottom: 4 },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: space.xl, paddingHorizontal: space.lg, paddingTop: 4 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
});
