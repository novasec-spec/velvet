import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirmAsync, toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { ReportSheet } from '@/components/report-sheet';
import { Avatar, Banner, Button, Icon, IconButton, Loading, T, VerifiedBadge } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { useCalls } from '@/lib/calls';
import { clockTime, errMsg, isVerified, showsOnline } from '@/lib/format';
import { otherOf } from '@/lib/matches';
import { pickImages, uploadImage } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { colors, MAX_WIDTH, radius, space } from '@/lib/theme';
import type { Match, Message, Profile } from '@/lib/types';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { me, uid } = useMe();
  const { startCall } = useCalls();
  const [match, setMatch] = useState<Match | null | undefined>(undefined);
  const [other, setOther] = useState<Profile | null>(null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [explicitNext, setExplicitNext] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: 'profile' | 'message'; id: string } | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [albumShared, setAlbumShared] = useState(false);
  const typingCh = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Typing indicator over a private Realtime channel only the two of you can join.
  useEffect(() => {
    const ch = supabase.channel(`vl-chat:${id}`, { config: { private: true, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if ((payload as { uid?: string })?.uid === uid) return;
      setOtherTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setOtherTyping(false), 3500);
    }).subscribe();
    typingCh.current = ch;
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      supabase.removeChannel(ch);
    };
  }, [id, uid]);

  function onType(v: string) {
    setText(v);
    const now = Date.now();
    if (v && now - lastTypingSent.current > 2000) {
      lastTypingSent.current = now;
      typingCh.current?.send({ type: 'broadcast', event: 'typing', payload: { uid } });
    }
  }

  useEffect(() => {
    if (!other) return;
    supabase
      .from('vl_album_access')
      .select('viewer_id')
      .eq('owner_id', uid)
      .eq('viewer_id', other.id)
      .maybeSingle()
      .then(({ data }) => setAlbumShared(!!data));
  }, [other, uid]);

  async function toggleAlbum() {
    setMenu(false);
    if (!other) return;
    if (albumShared) {
      const { error } = await supabase.from('vl_album_access').delete().eq('owner_id', uid).eq('viewer_id', other.id);
      if (error) return toast(errMsg(error), 'error');
      setAlbumShared(false);
      toast('Private album unshared', 'ok');
    } else {
      const { error } = await supabase.from('vl_album_access').insert({ owner_id: uid, viewer_id: other.id });
      if (error) return toast(errMsg(error), 'error');
      setAlbumShared(true);
      toast(`${other.display_name} can now see your private album`, 'ok');
    }
  }

  const markRead = useCallback(async () => {
    await supabase.from('vl_messages').update({ read_at: new Date().toISOString() }).eq('match_id', id).neq('sender_id', uid).is('read_at', null);
  }, [id, uid]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: m } = await supabase.from('vl_matches').select('*').eq('id', id).maybeSingle();
      if (!alive) return;
      setMatch((m as Match) ?? null);
      if (!m) return;
      const { data: p } = await supabase.from('vl_profiles').select('*').eq('id', otherOf(m as Match, uid)).maybeSingle();
      setOther((p as Profile) ?? null);
      const { data: list } = await supabase.from('vl_messages').select('*').eq('match_id', id).order('created_at', { ascending: false }).limit(100);
      if (!alive) return;
      setMsgs((list as Message[]) ?? []);
      markRead();
    })();
    const ch = supabase
      .channel(`vl-chat-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vl_messages', filter: `match_id=eq.${id}` }, (payload) => {
        const m = payload.new as Message;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [m, ...cur]));
        if (m.sender_id !== uid) markRead();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'vl_messages', filter: `match_id=eq.${id}` }, (payload) => {
        const m = payload.new as Message;
        setMsgs((cur) => (m.hidden ? cur.filter((x) => x.id !== m.id) : cur.map((x) => (x.id === m.id ? m : x))));
      })
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [id, uid, markRead]);

  async function send(extra?: Partial<Message>) {
    const body = text.trim();
    if (!body && !extra?.media_path) return;
    setSending(true);
    const { data, error } = await supabase
      .from('vl_messages')
      .insert({ match_id: id, sender_id: uid, kind: extra?.media_path ? 'image' : 'text', body: extra?.media_path ? '' : body, ...extra })
      .select('*')
      .single();
    setSending(false);
    if (error) return toast(errMsg(error), 'error');
    if (!extra?.media_path) setText('');
    setMsgs((cur) => (cur.some((x) => x.id === (data as Message).id) ? cur : [data as Message, ...cur]));
  }

  async function sendPhoto() {
    if (!isVerified(me)) {
      toast('Verify your profile to send photos.', 'info');
      return router.push('/verify');
    }
    try {
      const [img] = await pickImages();
      if (!img) return;
      setSending(true);
      const path = await uploadImage(img, `dm/${id}/${uid}`);
      await send({ media_path: path, is_explicit: explicitNext });
      setExplicitNext(false);
    } catch (e) {
      setSending(false);
      toast(errMsg(e), 'error');
    }
  }

  async function call() {
    if (!other) return;
    if (!isVerified(me)) {
      toast('Verify your profile to make video calls.', 'info');
      return router.push('/verify');
    }
    if (!isVerified(other)) return toast(`${other.display_name} needs to verify before you can video call.`, 'info');
    startCall(id, other.id);
  }

  async function block() {
    setMenu(false);
    if (!other) return;
    if (!(await confirmAsync(`Block ${other.display_name}?`, "They won't be able to see you or message you.", 'Block', true))) return;
    const { error } = await supabase.from('vl_blocks').insert({ blocker_id: uid, blocked_id: other.id });
    if (error) return toast(errMsg(error), 'error');
    toast('Blocked', 'ok');
    router.back();
  }

  async function unmatch() {
    setMenu(false);
    if (!(await confirmAsync('Unmatch?', 'This deletes the conversation for both of you.', 'Unmatch', true))) return;
    const { error } = await supabase.from('vl_matches').delete().eq('id', id);
    if (error) return toast(errMsg(error), 'error');
    router.back();
  }

  if (match === undefined) return <Loading />;
  if (match === null)
    return (
      <SafeAreaView style={styles.screen}>
        <View style={{ padding: space.xl, gap: space.md }}>
          <T variant="h2">Chat unavailable</T>
          <Button title="Back" kind="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.wrap}>
          <View style={styles.top}>
            <IconButton name="chevron-back" bg="transparent" onPress={() => (router.canGoBack() ? router.back() : router.replace('/matches'))} />
            <Pressable style={styles.who} onPress={() => other && router.push(`/profile/${other.id}`)}>
              <Avatar path={other?.avatar_path} size={38} online={showsOnline(other)} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <T style={{ fontWeight: '700' }} numberOfLines={1}>{other?.display_name ?? '...'}</T>
                  {isVerified(other) ? <VerifiedBadge size={14} /> : null}
                </View>
                <T variant="small" color={otherTyping ? colors.accent : undefined}>
                  {otherTyping ? 'typing…' : showsOnline(other) ? 'Online now' : 'Offline'}
                </T>
              </View>
            </Pressable>
            <IconButton name="videocam" color={colors.accent} onPress={call} label="Video call" />
            <IconButton name="ellipsis-vertical" bg="transparent" onPress={() => setMenu((m) => !m)} label="More" />
          </View>

          {menu ? (
            <View style={styles.menu}>
              <Button small kind="secondary" icon="flag" title="Report" onPress={() => { setMenu(false); if (other) setReport({ type: 'profile', id: other.id }); }} />
              <Button small kind="secondary" icon={albumShared ? 'lock-closed' : 'lock-open'} title={albumShared ? 'Unshare album' : 'Share private album'} onPress={toggleAlbum} />
              <Button small kind="secondary" icon="ban" title="Block" onPress={block} />
              <Button small kind="danger" icon="heart-dislike" title="Unmatch" onPress={unmatch} />
            </View>
          ) : null}

          {match.source === 'direct' && match.started_by !== uid ? (
            <View style={{ paddingHorizontal: space.md }}>
              <Banner icon="information-circle" text="This person messaged you directly without a match. Block or report them if they bother you." />
            </View>
          ) : null}

          <FlatList
            ref={listRef}
            data={msgs}
            inverted
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: space.md, gap: 6 }}
            renderItem={({ item: m }) => {
              const mine = m.sender_id === uid;
              if (m.kind === 'call') {
                return (
                  <View style={styles.callLog}>
                    <Icon name="videocam" size={14} color={colors.muted} />
                    <T variant="small">{m.body || 'Video call'} · {clockTime(m.created_at)}</T>
                  </View>
                );
              }
              return (
                <Pressable
                  onLongPress={() => !mine && setReport({ type: 'message', id: m.id })}
                  style={[styles.bubble, mine ? styles.mine : styles.theirs, m.media_path && { padding: 4 }]}>
                  {m.media_path ? (
                    <MediaImage path={m.media_path} explicit={m.is_explicit} style={{ width: 220, height: 280, borderRadius: radius.md }} />
                  ) : (
                    <T style={{ color: mine ? '#fff' : colors.text }}>{m.body}</T>
                  )}
                  <T variant="small" style={{ alignSelf: 'flex-end', fontSize: 11, color: mine ? 'rgba(255,255,255,0.75)' : colors.faint, marginTop: 2, marginRight: m.media_path ? 6 : 0 }}>
                    {clockTime(m.created_at)}
                    {mine && m.read_at ? '  · Seen' : ''}
                  </T>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', padding: space.xl, gap: 8, transform: [{ scaleY: -1 }] }}>
                <Avatar path={other?.avatar_path} size={80} />
                <T variant="h3">Say hi to {other?.display_name}</T>
                <T variant="small" style={{ textAlign: 'center' }}>Be respectful. Never send money to someone you haven't met.</T>
              </View>
            }
          />

          <View style={styles.composer}>
            <IconButton name="image" color={colors.violet} onPress={sendPhoto} disabled={sending} label="Send photo" />
            <Pressable onPress={() => setExplicitNext((x) => !x)} style={[styles.flag18, explicitNext && { backgroundColor: colors.accent }]} accessibilityLabel="Mark next photo as explicit">
              <T style={{ fontSize: 11, fontWeight: '800', color: explicitNext ? '#fff' : colors.faint }}>18+</T>
            </Pressable>
            <TextInput
              value={text}
              onChangeText={onType}
              placeholder="Message"
              placeholderTextColor={colors.faint}
              style={styles.input}
              multiline
              maxLength={2000}
              onSubmitEditing={() => send()}
              blurOnSubmit={false}
            />
            <IconButton name="send" bg={colors.accent} color="#fff" onPress={() => send()} disabled={sending || !text.trim()} label="Send" />
          </View>
        </View>
      </KeyboardAvoidingView>
      {report ? (
        <ReportSheet visible onClose={() => setReport(null)} targetType={report.type} targetId={report.id} targetUserId={other?.id} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  wrap: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  menu: { flexDirection: 'row', gap: 8, padding: space.md, flexWrap: 'wrap' },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface2, borderBottomLeftRadius: 6 },
  callLog: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.border },
  flag18: { height: 42, paddingHorizontal: 8, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: colors.surface, borderRadius: 21, paddingHorizontal: 16, paddingVertical: 10, color: colors.text, fontSize: 15, borderWidth: 1, borderColor: colors.border },
});
