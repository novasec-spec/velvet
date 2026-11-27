import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { confirmAsync, toast } from '@/components/feedback';
import { Avatar, Button, Chip, Header, IconButton, Input, LinkRow, Screen, Section, T, ToggleRow } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isPremium, timeAgo } from '@/lib/format';
import { clearLocation, hasLocation, shareApproxLocation } from '@/lib/location';
import { MEDIA_BUCKET, supabase, VERIFY_BUCKET } from '@/lib/supabase';
import { space } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function Settings() {
  const router = useRouter();
  const { me, uid, updateProfile, signOut, session } = useMe();
  const [blocked, setBlocked] = useState<Profile[]>([]);
  const [locAt, setLocAt] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const providers = (session?.user.app_metadata?.providers as string[] | undefined) ?? [session?.user.app_metadata?.provider ?? 'email'];
  const usesPassword = providers.includes('email');

  async function loadBlocked() {
    const { data: rows } = await supabase.from('vl_blocks').select('blocked_id').eq('blocker_id', uid);
    const ids = (rows ?? []).map((r: { blocked_id: string }) => r.blocked_id);
    if (!ids.length) return setBlocked([]);
    // Blocked people are hidden by RLS, so show what we can (ids) with a generic label.
    setBlocked(ids.map((id) => ({ id, display_name: 'Blocked member' }) as Profile));
  }

  useEffect(() => {
    loadBlocked();
    hasLocation(uid).then(setLocAt);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function set(patch: Partial<Profile>) {
    try {
      await updateProfile(patch);
    } catch (e) {
      toast(errMsg(e), 'error');
      if (errMsg(e).includes('Premium')) router.push('/premium');
    }
  }

  async function unblock(id: string) {
    await supabase.from('vl_blocks').delete().eq('blocker_id', uid).eq('blocked_id', id);
    loadBlocked();
  }

  async function explicitToggle(v: boolean) {
    if (v && !(await confirmAsync('Show explicit content?', 'Nudity and sexual content will appear without blur. You confirm you are 18+ and want to see it.', 'Show it'))) return;
    set({ show_explicit: v });
  }

  async function updateLocation() {
    setBusy('loc');
    try {
      const ok = await shareApproxLocation(uid);
      if (ok) {
        setLocAt(new Date().toISOString());
        toast('Location updated (approximate)', 'ok');
      } else toast('Location permission was denied.', 'info');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function removeLocation() {
    await clearLocation(uid).catch((e) => toast(errMsg(e), 'error'));
    setLocAt(null);
    toast('Location removed', 'ok');
  }

  async function changePassword() {
    if (newPassword.length < 8) return toast('Use at least 8 characters.', 'error');
    setBusy('pw');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(null);
    if (error) return toast(errMsg(error), 'error');
    setNewPassword('');
    toast('Password updated', 'ok');
  }

  async function removeFolder(bucket: string, prefix: string) {
    const { data } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 });
    const files = (data ?? []).filter((f) => f.id).map((f) => `${prefix}/${f.name}`);
    if (files.length) await supabase.storage.from(bucket).remove(files);
  }

  async function deleteProfile() {
    const ok = await confirmAsync(
      'Delete your Velvet profile?',
      'This permanently deletes your Velvet profile, photos, posts, matches and messages. It cannot be undone. Your login is shared with other apps on this account, so the login itself stays.',
      'Delete forever',
      true,
    );
    if (!ok) return;
    setBusy('delete');
    try {
      for (const folder of ['photos', 'posts', 'avatar', 'private']) await removeFolder(MEDIA_BUCKET, `${uid}/${folder}`).catch(() => undefined);
      await removeFolder(VERIFY_BUCKET, uid).catch(() => undefined);
      const { error } = await supabase.rpc('vl_delete_my_profile');
      if (error) throw error;
      toast('Your Velvet profile was deleted.', 'ok');
      await signOut();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => router.back()} />} title="Settings" />

      <Section title="Content">
        <ToggleRow
          icon="eye"
          title="Show explicit content"
          subtitle="Off: nudity is blurred until you tap it"
          value={me.show_explicit}
          onChange={explicitToggle}
        />
      </Section>

      <Section title="Privacy">
        <View style={{ gap: 8 }}>
          <ToggleRow
            icon="glasses"
            title="Incognito mode"
            subtitle={isPremium(me) ? 'Only people you like can see you, and your views are hidden' : 'Premium feature'}
            value={me.incognito}
            onChange={(v) => set({ incognito: v })}
          />
          <ToggleRow icon="ellipse" title="Show when I'm online" value={me.show_online !== false} onChange={(v) => set({ show_online: v })} />
          <ToggleRow icon="navigate" title="Show my distance" subtitle="People see a rounded distance, never your location" value={me.show_distance !== false} onChange={(v) => set({ show_distance: v })} />
          <View style={{ gap: 8, marginTop: 4 }}>
            <T variant="small">Who can message me without a match</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Anyone (Premium)" selected={(me.dm_policy ?? 'everyone') === 'everyone'} onPress={() => set({ dm_policy: 'everyone' })} />
              <Chip label="Verified only" icon="shield-checkmark" selected={me.dm_policy === 'verified'} onPress={() => set({ dm_policy: 'verified' })} />
              <Chip label="Matches only" icon="heart" selected={me.dm_policy === 'matches'} onPress={() => set({ dm_policy: 'matches' })} />
            </View>
          </View>
          <LinkRow icon="lock-closed" title="Private album" subtitle="Manage photos and who can see them" onPress={() => router.push('/album')} />
          <LinkRow icon="diamond" title="Premium" onPress={() => router.push('/premium')} />
        </View>
      </Section>

      <Section title="Location">
        <View style={{ gap: 8 }}>
          <T variant="small">
            {locAt ? `Approximate location saved ${timeAgo(locAt)} ago. We round it to about 1 km and never show it to anyone.` : 'Location is off. Turn it on to see distances and filter by distance.'}
          </T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small icon="location" title={locAt ? 'Update location' : 'Turn on location'} onPress={updateLocation} loading={busy === 'loc'} style={{ flex: 1 }} />
            {locAt ? <Button small kind="secondary" title="Remove" onPress={removeLocation} /> : null}
          </View>
        </View>
      </Section>

      <Section title={`Blocked · ${blocked.length}`}>
        {blocked.length ? (
          <View style={{ gap: 8 }}>
            {blocked.map((b) => (
              <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar size={36} />
                <T style={{ flex: 1 }}>{b.display_name}</T>
                <Button small kind="secondary" title="Unblock" onPress={() => unblock(b.id)} />
              </View>
            ))}
          </View>
        ) : (
          <T variant="muted">You haven't blocked anyone.</T>
        )}
      </Section>

      <Section title="Account">
        <View style={{ gap: 8 }}>
          <LinkRow icon="mail" title="Email" subtitle={session?.user.email ?? ''} right={<View />} />
          <LinkRow
            icon={providers.includes('google') ? 'logo-google' : 'key'}
            title="Sign-in method"
            subtitle={providers.map((p) => (p === 'google' ? 'Google' : p === 'email' ? 'Email & password' : p)).join(' + ')}
            right={<View />}
          />
          {usesPassword ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Input label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" autoComplete="new-password" />
              </View>
              <Button small title="Change" onPress={changePassword} loading={busy === 'pw'} />
            </View>
          ) : null}
          <LinkRow icon="create" title="Edit profile" onPress={() => router.push('/edit-profile')} />
          <LinkRow icon="shield-checkmark" title="Verification" subtitle={me.verification_status} onPress={() => router.push('/verify')} />
          <LinkRow icon="document-text" title="Community rules & terms" onPress={() => router.push('/guidelines')} />
          <LinkRow
            icon="log-out"
            title="Sign out"
            danger
            onPress={async () => {
              if (await confirmAsync('Sign out?', 'You can sign back in any time.', 'Sign out')) signOut();
            }}
          />
        </View>
      </Section>

      <Section title="Danger zone">
        <Button kind="danger" icon="trash" title="Delete my Velvet profile" onPress={deleteProfile} loading={busy === 'delete'} />
      </Section>
      <T variant="small" style={{ textAlign: 'center', marginTop: space.xl }}>Velvet · 18+ only</T>
    </Screen>
  );
}
