import { useRouter } from 'expo-router';
import { useState } from 'react';

import { toast } from '@/components/feedback';
import { ProfileForm, type ProfileDraft } from '@/components/profile-form';
import { Button, Header, IconButton, Screen } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg } from '@/lib/format';

export default function EditProfile() {
  const router = useRouter();
  const { me, uid, updateProfile } = useMe();
  const [busy, setBusy] = useState(false);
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

  async function save() {
    if (draft.display_name.trim().length < 2) return toast('Add a display name.', 'error');
    if (!draft.gender) return toast('Choose how you identify.', 'error');
    if (!draft.photo_paths.length) return toast('Keep at least one photo.', 'error');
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
      <ProfileForm uid={uid} draft={draft} onChange={setDraft} />
    </Screen>
  );
}
