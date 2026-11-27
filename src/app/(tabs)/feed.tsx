import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

import { toast } from '@/components/feedback';
import { PostCard } from '@/components/post-card';
import { Banner, Button, Empty, Header, IconButton, Loading, Screen } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isVerified } from '@/lib/format';
import { fetchLikedSet, fetchPosts } from '@/lib/posts';
import { colors, space } from '@/lib/theme';
import type { Post } from '@/lib/types';

export default function Feed() {
  const router = useRouter();
  const { me, uid } = useMe();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await fetchPosts();
      setPosts(p);
      setDone(p.length < 20);
      setLiked(await fetchLikedSet(uid, p.map((x) => x.id)));
    } catch (e) {
      toast(errMsg(e), 'error');
      setPosts([]);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function more() {
    if (!posts?.length || done) return;
    const older = await fetchPosts({ before: posts[posts.length - 1].created_at });
    if (older.length < 20) setDone(true);
    const l = await fetchLikedSet(uid, older.map((x) => x.id));
    setLiked((s) => new Set([...s, ...l]));
    setPosts((p) => [...(p ?? []), ...older]);
  }

  return (
    <Screen scroll={false} padded={false}>
      <View style={{ paddingHorizontal: space.lg }}>
        <Header title="Feed" right={<IconButton name="add" bg={colors.accent} color="#fff" onPress={() => router.push('/post/new')} label="New post" />} />
      </View>
      {posts === null ? (
        <Loading />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center' }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.accent}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            !isVerified(me) ? (
              <Banner
                icon="shield-checkmark"
                text="Verify your ID to post photos."
                action={<Button small kind="secondary" title="Verify" onPress={() => router.push('/verify')} />}
              />
            ) : undefined
          }
          renderItem={({ item }) => (
            <PostCard post={item} liked={liked.has(item.id)} onDeleted={(id) => setPosts((p) => p?.filter((x) => x.id !== id) ?? null)} />
          )}
          onEndReached={more}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <Empty icon="images" title="No posts yet" body="Be the first to share something." action={<Button title="Create a post" onPress={() => router.push('/post/new')} />} />
          }
        />
      )}
    </Screen>
  );
}
