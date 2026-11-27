import { useState } from 'react';
import { View } from 'react-native';

import { toast } from '@/components/feedback';
import { ProfileForm, type ProfileDraft } from '@/components/profile-form';
import { Banner, Button, Header, Input, Screen, Section, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ageFrom, errMsg, parseDob } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';

export default function Onboarding() {
  const { userId, refreshProfile, signOut, session } = useAuth();
  const googleName = String(session?.user.user_metadata?.full_name ?? session?.user.user_metadata?.name ?? '').split(' ')[0] ?? '';
  const [dd, setDd] = useState('');
  const [mm, setMm] = useState('');
  const [yyyy, setYyyy] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>({
    display_name: googleName.slice(0, 40),
    gender: null,
    looking_for: [],
    intentions: [],
    city: '',
    bio: '',
    interests: [],
    photo_paths: [],
  });

  async function save() {
    if (!userId) return;
    const dob = parseDob(dd, mm, yyyy);
    if (!dob) return toast('Enter your date of birth as DD MM YYYY.', 'error');
    if (ageFrom(dob) < 18) return toast('You must be 18 or older to use Velvet.', 'error');
    if (draft.display_name.trim().length < 2) return toast('Add a display name.', 'error');
    if (!draft.gender) return toast('Choose how you identify.', 'error');
    if (!draft.looking_for.length) return toast("Choose who you're interested in.", 'error');
    if (!draft.photo_paths.length) return toast('Add at least one photo.', 'error');
    setBusy(true);
    try {
      const { error } = await supabase.from('vl_profiles').insert({
        id: userId,
        display_name: draft.display_name.trim(),
        birthdate: dob,
        gender: draft.gender,
        looking_for: draft.looking_for,
        intentions: draft.intentions,
        city: draft.city.trim(),
        bio: draft.bio.trim(),
        interests: draft.interests,
        photo_paths: draft.photo_paths,
        avatar_path: draft.photo_paths[0],
      });
      if (error) throw error;
      await refreshProfile();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header right={<Button title="Sign out" kind="ghost" small onPress={signOut} />} />
      <T variant="h1">Set up your profile</T>
      <T variant="muted" style={{ marginTop: 6 }}>
        Profiles with photos get far more matches. Your main photo must not be explicit; keep the spicy stuff for posts and DMs.
      </T>
      {!userId ? null : (
        <>
          <Section title="Date of birth">
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Input placeholder="DD" value={dd} onChangeText={setDd} keyboardType="number-pad" maxLength={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Input placeholder="MM" value={mm} onChangeText={setMm} keyboardType="number-pad" maxLength={2} />
              </View>
              <View style={{ flex: 1.6 }}>
                <Input placeholder="YYYY" value={yyyy} onChangeText={setYyyy} keyboardType="number-pad" maxLength={4} />
              </View>
            </View>
            <T variant="small">Only your age is shown. You can't change this later, and it must match your ID when you verify.</T>
          </Section>
          <ProfileForm uid={userId} draft={draft} onChange={setDraft} />
          <View style={{ marginTop: space.xl, gap: space.md }}>
            <Banner icon="shield-checkmark" text="After this you can verify your ID to unlock photo posts, photo DMs and video calls." />
            <Button title="Finish" onPress={save} loading={busy} />
          </View>
        </>
      )}
    </Screen>
  );
}
