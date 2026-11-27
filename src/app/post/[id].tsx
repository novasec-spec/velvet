import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { toast } from '@/components/feedback';
import { PostCard } from '@/components/post-card';
import { ReportSheet } from '@/components/report-sheet';
import { Avatar, Empty, Header, Icon, IconButton, Input, Loading, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, timeAgo } from '@/lib/format';
import { fetchLikedSet, fetchPost } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/lib/theme';
import type { Comment, Post } from '@/lib/types';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { uid } = useMe();
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<Comment | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await fetchPost(id);
      setPost(p);
      if (p) setLiked((await fetchLikedSet(uid, [p.id])).has(p.id));
      const { data } = await supabase
        .from('vl_comments')
        .select('*, author:vl_profiles!vl_comments_author_id_fkey(id, display_name, avatar_path)')
        .eq('post_id', id)
        .order('created_at', { ascending: true })
        .limit(200);
      setComments((data as Comment[]) ?? []);
    } catch (e) {
      toast(errMsg(e), 'error');
      setPost(null);
    }
  }, [id, uid]);

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    const { error } = await supabase.from('vl_comments').insert({ post_id: id, author_id: uid, body });
    setSending(false);
    if (error) return toast(errMsg(error), 'error');
    setText('');
    load();
  }

  async function removeComment(c: Comment) {
    const { error } = await supabase.from('vl_comments').delete().eq('id', c.id);
    if (error) return toast(errMsg(error), 'error');
    setComments((x) => x.filter((y) => y.id !== c.id));
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/feed'))} />} title="Post" />
        {post === undefined ? (
          <Loading />
        ) : post === null ? (
          <Empty icon="eye-off" title="Post unavailable" body="It may have been removed or you don't have access." />
        ) : (
          <View style={{ gap: space.lg }}>
            <PostCard post={post} liked={liked} onDeleted={() => router.back()} />
            <T variant="label">Comments</T>
            {comments.map((c) => (
              <View key={c.id} style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => router.push(`/profile/${c.author_id}`)}>
                  <Avatar path={c.author?.avatar_path} size={32} />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }}>
                    {c.author?.display_name ?? 'Member'} <T variant="small">{timeAgo(c.created_at)}</T>
                  </T>
                  <T>{c.body}</T>
                </View>
                {c.author_id === uid || post.author_id === uid ? (
                  <Pressable onPress={() => removeComment(c)} hitSlop={8}>
                    <Icon name="trash-outline" size={16} color={colors.faint} />
                  </Pressable>
                ) : (
                  <Pressable onPress={() => setReportId(c)} hitSlop={8}>
                    <Icon name="flag-outline" size={16} color={colors.faint} />
                  </Pressable>
                )}
              </View>
            ))}
            {!comments.length ? <T variant="muted">No comments yet.</T> : null}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Input value={text} onChangeText={setText} placeholder="Add a comment" maxLength={500} onSubmitEditing={send} />
              </View>
              <IconButton name="send" bg={colors.accent} color="#fff" onPress={send} disabled={sending || !text.trim()} label="Send comment" />
            </View>
          </View>
        )}
        {reportId ? (
          <ReportSheet visible onClose={() => setReportId(null)} targetType="comment" targetId={reportId.id} targetUserId={reportId.author_id} />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
