import { supabase } from './supabase';
import type { Post } from './types';

const AUTHOR = 'author:vl_profiles!vl_posts_author_id_fkey(id, display_name, avatar_path, verification_status, premium_until)';

export async function fetchPosts(opts: { authorId?: string; before?: string; limit?: number } = {}) {
  let q = supabase
    .from('vl_posts')
    .select(`*, ${AUTHOR}`)
    .eq('status', 'visible')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 20);
  if (opts.authorId) q = q.eq('author_id', opts.authorId);
  if (opts.before) q = q.lt('created_at', opts.before);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Post[];
}

export async function fetchPost(id: string) {
  const { data, error } = await supabase.from('vl_posts').select(`*, ${AUTHOR}`).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Post | null;
}

export async function fetchLikedSet(userId: string, postIds: string[]) {
  if (!postIds.length) return new Set<string>();
  const { data } = await supabase.from('vl_post_likes').select('post_id').eq('user_id', userId).in('post_id', postIds);
  return new Set((data ?? []).map((r: { post_id: string }) => r.post_id));
}
