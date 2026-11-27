import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { toast } from '@/components/feedback';
import { Banner, Button, Header, Icon, IconButton, Screen, Section, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg } from '@/lib/format';
import { pickImages, uploadImage, type PickedImage } from '@/lib/media';
import { supabase, VERIFY_BUCKET } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { Verification } from '@/lib/types';

export default function Verify() {
  const router = useRouter();
  const { me, uid, refreshProfile } = useMe();
  const [idDoc, setIdDoc] = useState<PickedImage | null>(null);
  const [selfie, setSelfie] = useState<PickedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Verification | null>(null);

  useEffect(() => {
    supabase
      .from('vl_verifications')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setLast((data as Verification) ?? null));
  }, [uid]);

  async function pick(kind: 'id' | 'selfie', camera: boolean) {
    try {
      const [img] = await pickImages({ camera });
      if (!img) return;
      if (kind === 'id') setIdDoc(img);
      else setSelfie(img);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  }

  async function submit() {
    if (!idDoc || !selfie) return;
    setBusy(true);
    try {
      const idPath = await uploadImage(idDoc, uid, VERIFY_BUCKET);
      const selfiePath = await uploadImage(selfie, uid, VERIFY_BUCKET);
      const { error } = await supabase.from('vl_verifications').insert({ user_id: uid, id_doc_path: idPath, selfie_path: selfiePath });
      if (error) throw error;
      await refreshProfile();
      toast("Submitted. We'll review it shortly.", 'ok');
      router.back();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const status = me.verification_status;

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => router.back()} />} title="Verify your ID" />

      {status === 'verified' ? (
        <Banner icon="shield-checkmark" text="You're verified. Photo posts, photo DMs and video calls are unlocked." />
      ) : status === 'pending' ? (
        <Banner icon="time" text="Your ID is being reviewed. This usually takes less than a day." />
      ) : (
        <>
          {status === 'rejected' ? (
            <Banner icon="alert-circle" tone="warn" text={`Your last attempt was rejected${last?.review_note ? `: ${last.review_note}` : ''}. Please try again.`} />
          ) : null}
          <T variant="muted" style={{ marginTop: space.md }}>
            Verification proves you're a real adult. It's required before you can post photos, send photos in chat or video call. Your ID is only seen by the moderation team and is never shown on your profile.
          </T>

          <Section title="1. Photo of your ID">
            <T variant="small">National ID, passport or driving licence. Make sure your date of birth is readable.</T>
            <Slot img={idDoc} icon="card" onCamera={() => pick('id', true)} onLibrary={() => pick('id', false)} />
          </Section>

          <Section title="2. Selfie holding your ID">
            <T variant="small">Hold the same ID next to your face. Good light, no filters.</T>
            <Slot img={selfie} icon="person-circle" onCamera={() => pick('selfie', true)} onLibrary={() => pick('selfie', false)} />
          </Section>

          <Button title="Submit for review" style={{ marginTop: space.xl }} onPress={submit} loading={busy} disabled={!idDoc || !selfie} />
        </>
      )}
    </Screen>
  );
}

function Slot({ img, icon, onCamera, onLibrary }: { img: PickedImage | null; icon: 'card' | 'person-circle'; onCamera: () => void; onLibrary: () => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Pressable onPress={onCamera} style={styles.slot}>
        {img ? <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name={icon} size={40} color={colors.faint} />}
      </Pressable>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button small kind="secondary" icon="camera" title="Take photo" onPress={onCamera} style={{ flex: 1 }} />
        <Button small kind="secondary" icon="images" title="Upload" onPress={onLibrary} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { height: 190, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surface },
});
