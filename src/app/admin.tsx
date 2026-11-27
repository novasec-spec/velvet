import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { confirmAsync, toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { Avatar, Button, Chip, Empty, Header, IconButton, Input, Loading, Pill, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { ageFrom, errMsg, timeAgo } from '@/lib/format';
import { useSignedUrl } from '@/lib/media';
import { supabase, VERIFY_BUCKET } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { Message, Post, Profile, Report, Verification } from '@/lib/types';

type Tab = 'reports' | 'verifications' | 'stats';

export default function Admin() {
  const router = useRouter();
  const { me } = useMe();
  const [tab, setTab] = useState<Tab>('stats');

  if (me.role !== 'admin') {
    return (
      <Screen>
        <Header left={<IconButton name="chevron-back" onPress={() => router.back()} />} title="Moderation" />
        <Empty icon="lock-closed" title="Admins only" />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => router.back()} />} title="Moderation" />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
        <Chip label="Overview" icon="stats-chart" selected={tab === 'stats'} onPress={() => setTab('stats')} />
        <Chip label="Reports" icon="flag" selected={tab === 'reports'} onPress={() => setTab('reports')} />
        <Chip label="ID checks" icon="shield-checkmark" selected={tab === 'verifications'} onPress={() => setTab('verifications')} />
      </View>
      {tab === 'stats' ? <Stats onOpen={setTab} /> : tab === 'reports' ? <Reports /> : <Verifications />}
    </Screen>
  );
}

// ---------------- Overview ----------------
type StatsData = Record<string, number>;
const STAT_LABELS: { key: string; label: string; tab?: Tab }[] = [
  { key: 'members', label: 'Members' },
  { key: 'new_7d', label: 'New this week' },
  { key: 'active_24h', label: 'Active today' },
  { key: 'verified', label: 'Verified' },
  { key: 'premium', label: 'Premium' },
  { key: 'revenue_30d', label: 'Revenue 30d (KES)' },
  { key: 'matches', label: 'Matches' },
  { key: 'messages_24h', label: 'Messages today' },
  { key: 'posts', label: 'Posts' },
  { key: 'open_reports', label: 'Open reports', tab: 'reports' },
  { key: 'pending_verifications', label: 'ID checks waiting', tab: 'verifications' },
  { key: 'banned', label: 'Banned' },
];

function Stats({ onOpen }: { onOpen: (t: Tab) => void }) {
  const [data, setData] = useState<StatsData | null>(null);
  useEffect(() => {
    supabase.rpc('vl_admin_stats').then(({ data: d, error }) => {
      if (error) toast(errMsg(error), 'error');
      setData((d as StatsData) ?? {});
    });
  }, []);
  if (!data) return <Loading />;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {STAT_LABELS.map((s) => (
        <Pressable key={s.key} disabled={!s.tab} onPress={() => s.tab && onOpen(s.tab)} style={styles.stat}>
          <T variant="h2">{Number(data[s.key] ?? 0).toLocaleString()}</T>
          <T variant="small">{s.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

// ---------------- Reports ----------------
function Reports() {
  const [items, setItems] = useState<(Report & { target_profile?: Profile | null })[] | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('vl_reports')
      .select('*, target_profile:vl_profiles!vl_reports_target_user_id_fkey(*)')
      .eq('status', 'open')
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) toast(errMsg(error), 'error');
    // urgent first
    const list = ((data ?? []) as (Report & { target_profile?: Profile | null })[]).sort(
      (a, b) => Number(['underage', 'non_consensual'].includes(b.reason)) - Number(['underage', 'non_consensual'].includes(a.reason)),
    );
    setItems(list);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(r: Report, action: 'dismiss' | 'remove' | 'ban' | 'restore') {
    if (action === 'ban' && !(await confirmAsync('Ban this user?', 'They lose access and all their posts are removed.', 'Ban', true))) return;
    const { error } = await supabase.rpc('vl_admin_handle_report', { p_id: r.id, p_action: action });
    if (error) return toast(errMsg(error), 'error');
    setItems((x) => x?.filter((y) => y.id !== r.id) ?? null);
  }

  if (!items) return <Loading />;
  if (!items.length) return <Empty icon="checkmark-done" title="No open reports" />;
  return (
    <View style={{ gap: space.md }}>
      {items.map((r) => (
        <View key={r.id} style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pill
              label={r.reason.replace('_', ' ')}
              color={['underage', 'non_consensual'].includes(r.reason) ? colors.danger : colors.muted}
              bg={['underage', 'non_consensual'].includes(r.reason) ? 'rgba(248,113,113,0.15)' : colors.surface2}
              icon="flag"
            />
            <Pill label={r.target_type} />
            <T variant="small" style={{ marginLeft: 'auto' }}>{timeAgo(r.created_at)}</T>
          </View>
          {r.target_profile ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar path={r.target_profile.avatar_path} size={36} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{r.target_profile.display_name}, {ageFrom(r.target_profile.birthdate)}</T>
                <T variant="small">{r.target_profile.verification_status}{r.target_profile.is_banned ? ' · banned' : ''}</T>
              </View>
            </View>
          ) : null}
          {r.details ? <T variant="small" style={{ color: colors.text }}>"{r.details}"</T> : null}
          <TargetPreview r={r} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button small kind="secondary" title="Dismiss" onPress={() => act(r, 'dismiss')} />
            {r.target_type !== 'profile' ? <Button small kind="secondary" title="Remove content" onPress={() => act(r, 'remove')} /> : null}
            <Button small kind="danger" title="Ban user" onPress={() => act(r, 'ban')} />
          </View>
        </View>
      ))}
    </View>
  );
}

function TargetPreview({ r }: { r: Report }) {
  const [content, setContent] = useState<{ body?: string; media?: string[] } | null>(null);
  useEffect(() => {
    (async () => {
      if (r.target_type === 'post') {
        const { data } = await supabase.from('vl_posts').select('*').eq('id', r.target_id).maybeSingle();
        const p = data as Post | null;
        if (p) setContent({ body: p.body, media: p.media_paths });
      } else if (r.target_type === 'message') {
        const { data } = await supabase.from('vl_messages').select('*').eq('id', r.target_id).maybeSingle();
        const m = data as Message | null;
        if (m) setContent({ body: m.body, media: m.media_path ? [m.media_path] : [] });
      } else if (r.target_type === 'comment') {
        const { data } = await supabase.from('vl_comments').select('body').eq('id', r.target_id).maybeSingle();
        if (data) setContent({ body: (data as { body: string }).body });
      }
    })();
  }, [r]);
  if (!content) return null;
  return (
    <View style={{ gap: 6 }}>
      {content.body ? <T variant="small" style={{ color: colors.text }}>{content.body}</T> : null}
      {content.media?.length ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {content.media.slice(0, 4).map((m) => (
            <MediaImage key={m} path={m} explicit compact style={{ width: 72, height: 72, borderRadius: 8 }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------- Verifications ----------------
function Verifications() {
  const [items, setItems] = useState<(Verification & { user?: Profile | null })[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('vl_verifications')
      .select('*, user:vl_profiles!vl_verifications_user_id_fkey(*)')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(50);
    if (error) toast(errMsg(error), 'error');
    setItems((data as (Verification & { user?: Profile | null })[]) ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function review(v: Verification, approve: boolean) {
    const { error } = await supabase.rpc('vl_admin_review_verification', { p_id: v.id, p_approve: approve, p_note: notes[v.id] ?? '' });
    if (error) return toast(errMsg(error), 'error');
    setItems((x) => x?.filter((y) => y.id !== v.id) ?? null);
  }

  if (!items) return <Loading />;
  if (!items.length) return <Empty icon="checkmark-done" title="No pending ID checks" />;
  return (
    <View style={{ gap: space.md }}>
      <T variant="small">
        Approve only if the ID looks genuine, the face matches the selfie and the profile photos, and the date of birth on the ID shows they are 18+.
      </T>
      {items.map((v) => (
        <View key={v.id} style={styles.card}>
          {v.user ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar path={v.user.avatar_path} size={40} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{v.user.display_name}</T>
                <T variant="small">Profile DOB: {v.user.birthdate} (age {ageFrom(v.user.birthdate)}) · {timeAgo(v.created_at)}</T>
              </View>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PrivateImage path={v.id_doc_path} label="ID" />
            <PrivateImage path={v.selfie_path} label="Selfie" />
          </View>
          <Input placeholder="Note to user if rejecting (optional)" value={notes[v.id] ?? ''} onChangeText={(t) => setNotes((n) => ({ ...n, [v.id]: t }))} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small kind="danger" title="Reject" onPress={() => review(v, false)} style={{ flex: 1 }} />
            <Button small title="Approve" onPress={() => review(v, true)} style={{ flex: 1 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function PrivateImage({ path, label }: { path: string; label: string }) {
  const url = useSignedUrl(path, VERIFY_BUCKET);
  const [big, setBig] = useState(false);
  return (
    <Pressable onPress={() => setBig((b) => !b)} style={[styles.idImg, big && { height: 360 }]}>
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : null}
      <View style={styles.idLabel}>
        <T variant="small" style={{ color: '#fff' }}>{label}</T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stat: { width: '31.6%', minWidth: 100, flexGrow: 1, gap: 2, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  idImg: { flex: 1, height: 180, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface3 },
  idLabel: { position: 'absolute', left: 6, top: 6, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
});
