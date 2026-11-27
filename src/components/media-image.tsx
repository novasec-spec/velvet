import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useSignedUrl } from '@/lib/media';
import { colors } from '@/lib/theme';

import { Icon, T } from './ui';

/**
 * Private media from storage. Explicit media stays blurred until the viewer
 * opted in (Settings > Show explicit content) or taps to reveal this one item.
 */
export function MediaImage({
  path,
  explicit,
  style,
  onPress,
  contentFit = 'cover',
  compact,
}: {
  path: string;
  explicit?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  contentFit?: 'cover' | 'contain';
  /** Small thumbnails: show only the icon on the blur veil. */
  compact?: boolean;
}) {
  const url = useSignedUrl(path);
  const { profile } = useAuth();
  const [revealed, setRevealed] = useState(false);
  const blurred = !!explicit && !profile?.show_explicit && !revealed;

  return (
    <Pressable onPress={blurred ? () => setRevealed(true) : onPress} style={[styles.wrap, style]}>
      {url ? (
        <Image
          source={{ uri: url }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          blurRadius={blurred ? 60 : 0}
          transition={150}
        />
      ) : null}
      {blurred ? (
        <View style={styles.veil}>
          <Icon name="eye-off" size={compact ? 18 : 26} color="#fff" />
          {compact ? null : (
            <>
              <T style={{ color: '#fff', fontWeight: '700' }}>Explicit content</T>
              <T variant="small" style={{ color: '#ddd' }}>Tap to view</T>
            </>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface3, overflow: 'hidden' },
  veil: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(11,7,16,0.45)' },
});
