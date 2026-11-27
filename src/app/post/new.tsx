import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { MediaImage } from '@/components/media-image';
import { Banner, Button, Chip, Header, Icon, IconButton, Input, Screen, Section, T, ToggleRow } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isPremium, isVerified } from '@/lib/format';
import { pickImages, uploadImage } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';

export default function NewPost() {
  const router = useRouter();
  const { me, uid } = useMe();
  const verified = isVerified(me);
  const [body, setBody] = useState('');
  const [media, setMedia] = useState<string[]>([]);
  const [explicit, setExplicit] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'matches' | 'premium'>('public');
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function addMedia() {
    if (!verified) return router.push('/verify');
    try {
      const picked = await pickImages({ multiple: true, max: 6 - media.length });
      if (!picked.length) return;
      setUploading(true);
      const paths: string[] = [];
      for (const img of picked.slice(0, 6 - media.length)) paths.push(await uploadImage(img, `${uid}/posts`));
      setMedia((m) => [...m, ...paths]);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setUploading(false);
    }
  }

  function removeMedia(p: string) {
    setMedia((m) => m.filter((x) => x !== p));
    supabase.storage.from('vl-media').remove([p]);
  }

  async function publish() {
    if (!body.trim() && !media.length) return toast('Write something or add a photo.', 'error');
    if (media.length && !consent) return toast('Confirm the consent statement first.', 'error');
    setBusy(true);
    try {
      const { error } = await supabase.from('vl_posts').insert({
        author_id: uid,
        body: body.trim(),
        media_paths: media,
        is_explicit: explicit,
        visibility,
        consent_confirmed: media.length ? consent : false,
      });
      if (error) throw error;
      toast('Posted', 'ok');
      router.back();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header
        left={<IconButton name="close" onPress={() => router.back()} />}
        title="New post"
        right={<Button small title="Post" onPress={publish} loading={busy} disabled={uploading} />}
      />
      <Input value={body} onChangeText={setBody} placeholder="What's on your mind?" multiline maxLength={2000} />

      <Section title="Photos">
        {!verified ? (
          <Banner
            icon="shield-checkmark"
            text="Photo posts are for verified members only. It keeps fakes and minors off Velvet."
            action={<Button small kind="secondary" title="Verify" onPress={() => router.push('/verify')} />}
          />
        ) : (
          <View style={styles.grid}>
            {media.map((p) => (
              <View key={p} style={styles.cell}>
                <MediaImage path={p} style={StyleSheet.absoluteFill} />
                <Pressable style={styles.remove} onPress={() => removeMedia(p)}>
                  <Icon name="close" size={14} color="#fff" />
                </Pressable>
              </View>
            ))}
            {media.length < 6 ? (
              <Pressable style={[styles.cell, styles.add]} onPress={addMedia} disabled={uploading}>
                <Icon name={uploading ? 'hourglass' : 'image'} size={26} color={colors.accent} />
                <T variant="small">{uploading ? 'Uploading' : 'Add'}</T>
              </Pressable>
            ) : null}
          </View>
        )}
      </Section>

      <Section title="Who can see this">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Everyone" icon="globe" selected={visibility === 'public'} onPress={() => setVisibility('public')} />
          <Chip label="Matches only" icon="people" selected={visibility === 'matches'} onPress={() => setVisibility('matches')} />
          <Chip
            label="Premium members"
            icon="diamond"
            selected={visibility === 'premium'}
            onPress={() => (isPremium(me) ? setVisibility('premium') : router.push('/premium'))}
          />
        </View>
      </Section>

      <Section title="Content">
        <ToggleRow
          icon="eye-off"
          title="Contains nudity or sexual content"
          subtitle="It will be blurred for anyone who hasn't opted in."
          value={explicit}
          onChange={setExplicit}
        />
      </Section>

      {media.length ? (
        <Pressable style={[styles.consent, consent && { borderColor: colors.accent }]} onPress={() => setConsent((c) => !c)}>
          <Icon name={consent ? 'checkbox' : 'square-outline'} size={22} color={consent ? colors.accent : colors.muted} />
          <T variant="small" style={{ flex: 1, color: colors.text }}>
            I confirm everyone shown is 18 or older, agreed to be photographed and to this being posted, and that I have the right to share it. Breaking this gets you banned and may be reported to the police.
          </T>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.5%', aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  remove: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  consent: { flexDirection: 'row', gap: 10, marginTop: space.lg, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
