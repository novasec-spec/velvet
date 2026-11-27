import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { confirmAsync, toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { Avatar, Banner, Button, Header, Icon, IconButton, Loading, Screen, Section, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isVerified, timeAgo } from '@/lib/format';
import { pickImages, uploadImage } from '@/lib/media';
import { fetchNotifications } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { PrivatePhoto, Profile } from '@/lib/types';

type Access = { viewer_id: string; created_at: string; viewer: Pick<Profile, 'id' | 'display_name' | 'avatar_path'> | null };
type Req = { actor_id: string; created_at: string; actor: Pick<Profile, 'id' | 'display_name' | 'avatar_path'> | null };

/** My private album: photos only people I approve can see. */
export default function Album() {
  const router = useRouter();
  const { me, uid } = useMe();
  const [photos, setPhotos] = useState<PrivatePhoto[] | null>(null);
  const [access, setAccess] = useState<Access[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const [{ data: ph }, { data: ac }, notifs] = await Promise.all([
      supabase.from('vl_private_photos').select('*').eq('owner_id', uid).order('created_at', { ascending: false }),
      supabase.from('vl_album_access').select('viewer_id, created_at, viewer:vl_profiles!vl_album_access_viewer_id_fkey(id, display_name, avatar_path)').eq('owner_id', uid),
      fetchNotifications(uid).catch(() => []),
    ]);
    setPhotos((ph as PrivatePhoto[]) ?? []);
    const acc = (ac as unknown as Access[]) ?? [];
    setAccess(acc);
    const granted = new Set(acc.map((a) => a.viewer_id));
    const seen = new Set<string>();
    setRequests(
      notifs
        .filter((n) => n.kind === 'album_request' && n.actor_id && !granted.has(n.actor_id) && !seen.has(n.actor_id) && seen.add(n.actor_id))
        .map((n) => ({ actor_id: n.actor_id!, created_at: n.created_at, actor: n.actor ?? null })),
    );
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function add() {
    if (!isVerified(me)) return router.push('/verify');
    try {
      const picked = await pickImages({ multiple: true, max: 10 });
      if (!picked.length) return;
      setUploading(true);
      for (const img of picked) {
        const path = await uploadImage(img, `${uid}/private`);
        const { error } = await supabase.from('vl_private_photos').insert({ owner_id: uid, path, is_explicit: true });
        if (error) throw error;
      }
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function remove(p: PrivatePhoto) {
    if (!(await confirmAsync('Delete photo?', 'It will be removed from your private album.', 'Delete', true))) return;
    await supabase.from('vl_private_photos').delete().eq('id', p.id);
    await supabase.storage.from('vl-media').remove([p.path]);
    setPhotos((x) => x?.filter((y) => y.id !== p.id) ?? null);
  }

  async function grant(viewerId: string) {
    const { error } = await supabase.from('vl_album_access').insert({ owner_id: uid, viewer_id: viewerId });
    if (error) return toast(errMsg(error), 'error');
    toast('Album shared', 'ok');
    load();
  }

  async function revoke(viewerId: string) {
    const { error } = await supabase.from('vl_album_access').delete().eq('owner_id', uid).eq('viewer_id', viewerId);
    if (error) return toast(errMsg(error), 'error');
    setAccess((x) => x.filter((a) => a.viewer_id !== viewerId));
  }

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/me'))} />} title="Private album" />
      <T variant="muted">Only matches you approve can see these. Share it from any chat, or approve requests below.</T>

      {!isVerified(me) ? (
        <View style={{ marginTop: space.md }}>
          <Banner icon="shield-checkmark" text="Verify your ID to use a private album." action={<Button small kind="secondary" title="Verify" onPress={() => router.push('/verify')} />} />
        </View>
      ) : null}

      {requests.length ? (
        <Section title={`Requests · ${requests.length}`}>
          <View style={{ gap: 8 }}>
            {requests.map((r) => (
              <View key={r.actor_id} style={styles.personRow}>
                <Avatar path={r.actor?.avatar_path} size={40} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }}>{r.actor?.display_name ?? 'Member'}</T>
                  <T variant="small">Asked {timeAgo(r.created_at)} ago</T>
                </View>
                <Button small title="Share" onPress={() => grant(r.actor_id)} />
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <Section title={`Photos · ${photos?.length ?? 0}/30`} right={<Button small kind="secondary" icon="add" title={uploading ? 'Uploading…' : 'Add'} onPress={add} disabled={uploading} />}>
        {photos === null ? (
          <Loading />
        ) : photos.length ? (
          <View style={styles.grid}>
            {photos.map((p) => (
              <View key={p.id} style={styles.cell}>
                <MediaImage path={p.path} style={StyleSheet.absoluteFill} />
                <Pressable style={styles.remove} onPress={() => remove(p)} accessibilityLabel="Delete photo">
                  <Icon name="trash" size={14} color="#fff" />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <T variant="muted">No private photos yet.</T>
        )}
      </Section>

      <Section title={`Who can see it · ${access.length}`}>
        {access.length ? (
          <View style={{ gap: 8 }}>
            {access.map((a) => (
              <View key={a.viewer_id} style={styles.personRow}>
                <Avatar path={a.viewer?.avatar_path} size={40} />
                <T style={{ flex: 1, fontWeight: '700' }}>{a.viewer?.display_name ?? 'Member'}</T>
                <Button small kind="danger" title="Revoke" onPress={() => revoke(a.viewer_id)} />
              </View>
            ))}
          </View>
        ) : (
          <T variant="muted">Nobody yet.</T>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.6%', aspectRatio: 0.8, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface3 },
  remove: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface },
});
