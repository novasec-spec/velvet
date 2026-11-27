import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, gradients, space } from '@/lib/theme';

import { Button, Icon, T } from './ui';

/** Branded loading / error screen so nobody ever stares at a blank page. */
export function Splash({ message, error, onRetry, onSignOut }: { message?: string; error?: string | null; onRetry?: () => void; onSignOut?: () => void }) {
  return (
    <View style={styles.wrap}>
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
        <Icon name="flame" size={36} color="#fff" />
      </LinearGradient>
      <T variant="h1" style={{ marginTop: space.lg }}>Velvet</T>
      {error ? (
        <View style={{ alignItems: 'center', gap: space.md, marginTop: space.lg, maxWidth: 320 }}>
          <T variant="muted" style={{ textAlign: 'center' }}>{error}</T>
          {onRetry ? <Button title="Try again" icon="refresh" onPress={onRetry} /> : null}
          {onSignOut ? <Button title="Sign out" kind="ghost" onPress={onSignOut} /> : null}
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 10, marginTop: space.lg }}>
          <ActivityIndicator color={colors.accent} />
          <T variant="small">{message ?? 'Loading…'}</T>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  logo: { width: 76, height: 76, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
