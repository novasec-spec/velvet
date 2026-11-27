import { supabase } from './supabase';
import type { Match, Message, Profile } from './types';

export interface Conversation {
  match: Match;
  other: Profile | null;
  last: Message | null;
  unread: number;
}

export async function fetchConversations(uid: string): Promise<Conversation[]> {
  const { data: matches, error } = await supabase
    .from('vl_matches')
    .select('*')
    .or(`user_a.eq.${uid},user_b.eq.${uid}`)
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  const ms = (matches ?? []) as Match[];
  if (!ms.length) return [];

  const otherIds = ms.map((m) => (m.user_a === uid ? m.user_b : m.user_a));
  const [{ data: profiles }, { data: msgs }] = await Promise.all([
    supabase.from('vl_profiles').select('*').in('id', otherIds),
    supabase
      .from('vl_messages')
      .select('*')
      .in('match_id', ms.map((m) => m.id))
      .order('created_at', { ascending: false })
      .limit(500),
  ]);
  const pMap = new Map((profiles as Profile[] | null ?? []).map((p) => [p.id, p]));
  const lastMap = new Map<string, Message>();
  const unreadMap = new Map<string, number>();
  for (const m of (msgs as Message[] | null) ?? []) {
    if (!lastMap.has(m.match_id)) lastMap.set(m.match_id, m);
    if (m.sender_id !== uid && !m.read_at) unreadMap.set(m.match_id, (unreadMap.get(m.match_id) ?? 0) + 1);
  }
  return ms
    .map((m) => ({
      match: m,
      other: pMap.get(m.user_a === uid ? m.user_b : m.user_a) ?? null,
      last: lastMap.get(m.id) ?? null,
      unread: unreadMap.get(m.id) ?? 0,
    }))
    .filter((c) => c.other); // hides banned / blocked people
}

export function otherOf(m: Match, uid: string) {
  return m.user_a === uid ? m.user_b : m.user_a;
}
