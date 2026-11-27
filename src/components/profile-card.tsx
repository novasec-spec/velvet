import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ageFrom, distanceLabel, genderLabel, intentionLabel, isAvailable, isPremium, isVerified, showsOnline } from '@/lib/format';
import { colors, gradients, radius } from '@/lib/theme';
import type { Profile } from '@/lib/types';

import { MediaImage } from './media-image';
import { Pill, PremiumBadge, T, VerifiedBadge } from './ui';

/** Big swipe-style card with tappable photo carousel. */
export function ProfileCard({ p, onOpen, distanceKm }: { p: Profile; onOpen?: () => void; distanceKm?: number | null }) {
  const photos = p.photo_paths.length ? p.photo_paths : p.avatar_path ? [p.avatar_path] : [];
  const [i, setI] = useState(0);
  const cur = photos[i];

  return (
    <View style={styles.card}>
      {cur ? <MediaImage key={cur} path={cur} style={StyleSheet.absoluteFill} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface3 }]} />}

      {photos.length > 1 ? (
        <>
          <View style={styles.bars}>
            {photos.map((ph, idx) => (
              <View key={ph} style={[styles.bar, idx === i && { backgroundColor: '#fff' }]} />
            ))}
          </View>
          <Pressable style={[styles.tap, { left: 0 }]} onPress={() => setI((x) => Math.max(0, x - 1))} />
          <Pressable style={[styles.tap, { right: 0 }]} onPress={() => setI((x) => Math.min(photos.length - 1, x + 1))} />
        </>
      ) : null}

      <LinearGradient colors={gradients.fade} style={styles.info} pointerEvents="box-none">
        <Pressable onPress={onOpen} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T variant="h1" style={{ fontSize: 28, flexShrink: 1 }} numberOfLines={1}>
              {p.display_name}, {ageFrom(p.birthdate)}
            </T>
            {isVerified(p) ? <VerifiedBadge size={22} /> : null}
            {isPremium(p) ? <PremiumBadge size={18} /> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {isAvailable(p) ? <Pill label="Available now" color={colors.gold} bg={colors.goldSoft} icon="flash" /> : null}
            {showsOnline(p) ? <Pill label="Online" color={colors.success} bg="rgba(52,211,153,0.15)" icon="ellipse" /> : null}
            {distanceLabel(distanceKm) ? <Pill label={distanceLabel(distanceKm)!} icon="navigate" color="#eee" bg="rgba(255,255,255,0.12)" /> : null}
            {p.city ? <Pill label={p.city} icon="location" color="#eee" bg="rgba(255,255,255,0.12)" /> : null}
            <Pill label={genderLabel(p.gender)} color="#eee" bg="rgba(255,255,255,0.12)" />
            {p.intentions.slice(0, 2).map((x) => (
              <Pill key={x} label={intentionLabel(x)} color={colors.text} bg={colors.accentSoft} />
            ))}
          </View>
          {p.prompts?.[0]?.a ? (
            <T numberOfLines={2} style={{ color: '#e9e1f5' }}>
              <T style={{ fontWeight: '700', color: colors.accent }}>{p.prompts[0].q}: </T>
              {p.prompts[0].a}
            </T>
          ) : p.bio ? (
            <T numberOfLines={2} style={{ color: '#e9e1f5' }}>
              {p.bio}
            </T>
          ) : null}
        </Pressable>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bars: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', gap: 4, zIndex: 2 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  tap: { position: 'absolute', top: 0, bottom: 140, width: '40%', zIndex: 1 },
  info: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingBottom: 18, paddingTop: 80, zIndex: 3 },
});
