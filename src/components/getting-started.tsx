import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { useMe } from '@/lib/auth';
import { errMsg, isAvailable, profileCompleteness } from '@/lib/format';
import { hasLocation, shareApproxLocation } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';

import { toast } from './feedback';
import { Icon, T, type IconName } from './ui';

const SITE = 'https://velvet-theta-eight.vercel.app';

export async function inviteFriends() {
  const message = `Join me on Velvet, a place for verified adults (18+) to meet: ${SITE}`;
  try {
    if (Platform.OS === 'web') {
      const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: { text: string; url: string }) => Promise<void> }) : null;
      if (nav?.share) await nav.share({ text: message, url: SITE });
      else {
        await navigator.clipboard.writeText(message);
        toast('Invite link copied', 'ok');
      }
    } else {
      await Share.share({ message });
    }
  } catch {
    // user closed the share sheet
  }
}

/** Checklist shown to new members (and whenever Discover runs dry) so the first screen is never empty. */
export function GettingStarted({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const { me, uid, refreshProfile } = useMe();
  const [locAt, setLocAt] = useState<string | null | undefined>(undefined);
  const [postCount, setPostCount] = useState<number | null>(null);
  const comp = profileCompleteness(me);

  useEffect(() => {
    hasLocation(uid).then(setLocAt);
    supabase
      .from('vl_posts')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', uid)
      .then(({ count }) => setPostCount(count ?? 0));
  }, [uid]);

  const items: { icon: IconName; title: string; body: string; done: boolean; onPress: () => void }[] = [
    {
      icon: 'person-circle',
      title: `Profile ${comp.pct}% complete`,
      body: comp.missing[0]?.label ?? 'Looking great',
      done: comp.pct === 100,
      onPress: () => router.push((comp.missing[0]?.route ?? '/edit-profile') as '/edit-profile'),
    },
    {
      icon: 'shield-checkmark',
      title: 'Verify your ID',
      body: me.verification_status === 'pending' ? 'Under review' : 'Unlocks photo posts, photo DMs and video calls',
      done: me.verification_status === 'verified',
      onPress: () => router.push('/verify'),
    },
    {
      icon: 'location',
      title: 'Show distance',
      body: locAt ? 'Location on (approximate, ~1 km)' : 'See how close people are',
      done: !!locAt,
      onPress: async () => {
        try {
          const ok = await shareApproxLocation(uid);
          if (ok) {
            setLocAt(new Date().toISOString());
            toast('Location saved (approximate)', 'ok');
          } else toast('Location permission was denied.', 'info');
        } catch (e) {
          toast(errMsg(e), 'error');
        }
      },
    },
    {
      icon: 'flash',
      title: 'Free tonight?',
      body: isAvailable(me) ? 'You show as available' : 'Show as available for 3 hours',
      done: isAvailable(me),
      onPress: async () => {
        const { error } = await supabase.rpc('vl_set_available', { p_hours: 3 });
        if (error) return toast(errMsg(error), 'error');
        await refreshProfile();
        toast("You're marked as available for 3 hours", 'ok');
      },
    },
    {
      icon: 'images',
      title: 'Make your first post',
      body: 'Say hi to the community',
      done: (postCount ?? 0) > 0,
      onPress: () => router.push('/post/new'),
    },
    {
      icon: 'share-social',
      title: 'Invite friends',
      body: 'Velvet is new. Bring people you know.',
      done: false,
      onPress: inviteFriends,
    },
  ];
  const visible = compact ? items.filter((i) => !i.done).slice(0, 3) : items;

  return (
    <View style={{ gap: 8 }}>
      {visible.map((i) => (
        <Pressable key={i.title} onPress={i.onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
          <View style={[styles.icon, i.done && { backgroundColor: 'rgba(52,211,153,0.15)' }]}>
            <Icon name={i.done ? 'checkmark' : i.icon} size={18} color={i.done ? colors.success : colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>{i.title}</T>
            <T variant="small">{i.body}</T>
          </View>
          <Icon name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
