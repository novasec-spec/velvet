import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { confirmAsync, toast } from '@/components/feedback';
import { Avatar, Button, Header, IconButton, LinkRow, Screen, Section, T, ToggleRow } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isPremium } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function Settings() {
  const router = useRouter();
  const { me, uid, updateProfile, signOut, session } = useMe();
  const [blocked, setBlocked] = useState<Profile[]>([]);

  async function loadBlocked() {
    const { data: rows } = await supabase.from('vl_blocks').select('blocked_id').eq('blocker_id', uid);
    const ids = (rows ?? []).map((r: { blocked_id: string }) => r.blocked_id);
    if (!ids.length) return setBlocked([]);
    // Blocked people are hidden by RLS, so show what we can (ids) with a generic label.
    setBlocked(ids.map((id) => ({ id, display_name: 'Blocked member' }) as Profile));
  }

  useEffect(() => {
    loadBlocked();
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
            subtitle={isPremium(me) ? 'Only people you like can see you' : 'Premium feature'}
            value={me.incognito}
            onChange={(v) => set({ incognito: v })}
          />
          <LinkRow icon="diamond" title="Premium" onPress={() => router.push('/premium')} />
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
      <T variant="small" style={{ textAlign: 'center', marginTop: space.xl }}>Velvet · 18+ only</T>
    </Screen>
  );
}
