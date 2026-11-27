import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { toast } from '@/components/feedback';
import { detailsFromProfile, detailsToPatch, ProfileDetailsForm, type DetailsDraft } from '@/components/profile-details-form';
import { ProfileForm, type ProfileDraft } from '@/components/profile-form';
import { Button, Chip, Header, IconButton, Screen } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg } from '@/lib/format';
import { space } from '@/lib/theme';

export default function EditProfile() {
  const router = useRouter();
  const { me, uid, updateProfile } = useMe();
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'basics' | 'details'>('basics');
  const [draft, setDraft] = useState<ProfileDraft>({
    display_name: me.display_name,
    gender: me.gender,
    looking_for: me.looking_for,
    intentions: me.intentions,
    city: me.city,
    bio: me.bio,
    interests: me.interests,
    photo_paths: me.photo_paths,
  });
  const [details, setDetails] = useState<DetailsDraft>(detailsFromProfile(me));

  async function save() {
    if (draft.display_name.trim().length < 2) return toast('Add a display name.', 'error');
    if (!draft.gender) return toast('Choose how you identify.', 'error');
    if (!draft.photo_paths.length) return toast('Keep at least one photo.', 'error');
    const d = detailsToPatch(details);
    if (d.error) return toast(d.error, 'error');
    setBusy(true);
    try {
      await updateProfile({
        display_name: draft.display_name.trim(),
        gender: draft.gender,
        looking_for: draft.looking_for,
        intentions: draft.intentions,
        city: draft.city.trim(),
        bio: draft.bio.trim(),
        interests: draft.interests,
        photo_paths: draft.photo_paths,
        avatar_path: draft.photo_paths[0],
        ...(d.patch as object),
      });
      toast('Saved', 'ok');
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
        left={<IconButton name="chevron-back" onPress={() => router.back()} />}
        title="Edit profile"
        right={<Button small title="Save" onPress={save} loading={busy} />}
      />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.sm }}>
        <Chip label="Basics & photos" icon="images" selected={tab === 'basics'} onPress={() => setTab('basics')} />
        <Chip label="Details & prompts" icon="chatbox-ellipses" selected={tab === 'details'} onPress={() => setTab('details')} />
      </View>
      {tab === 'basics' ? (
        <ProfileForm uid={uid} draft={draft} onChange={setDraft} />
      ) : (
        <ProfileDetailsForm draft={details} onChange={setDetails} />
      )}
      <View style={{ marginTop: space.xl }}>
        <Button title="Save changes" onPress={save} loading={busy} />
      </View>
    </Screen>
  );
}
