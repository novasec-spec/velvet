import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ageFrom, isVerified, showsOnline, timeAgo } from '@/lib/format';
import { colors, radius } from '@/lib/theme';
import type { Profile } from '@/lib/types';

import { MediaImage } from './media-image';
import { T, VerifiedBadge } from './ui';

/** Grid of people (likes, viewers). `locked` blurs everything behind a Premium wall. */
export function PeopleGrid({ people, locked, subtitle }: { people: (Profile & { at?: string })[]; locked?: boolean; subtitle?: (p: Profile & { at?: string }) => string }) {
  const router = useRouter();
  return (
    <View style={styles.grid}>
      {people.map((p) => (
        <Pressable key={p.id} disabled={locked} onPress={() => router.push(`/profile/${p.id}`)} style={styles.cell}>
          {p.avatar_path ? <MediaImage path={p.avatar_path} explicit={locked} compact style={StyleSheet.absoluteFill} /> : null}
          {!locked ? (
            <View style={styles.name}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {showsOnline(p) ? <View style={styles.online} /> : null}
                <T variant="small" style={{ color: '#fff', fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                  {p.display_name}, {ageFrom(p.birthdate)}
                </T>
                {isVerified(p) ? <VerifiedBadge size={12} /> : null}
              </View>
              {subtitle ? <T variant="small" style={{ color: '#ddd', fontSize: 11 }}>{subtitle(p)}</T> : p.at ? <T variant="small" style={{ color: '#ddd', fontSize: 11 }}>{timeAgo(p.at)}</T> : null}
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.6%', aspectRatio: 0.75, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface3 },
  name: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 6, backgroundColor: 'rgba(0,0,0,0.55)' },
  online: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
});
