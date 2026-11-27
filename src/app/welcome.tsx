import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GoogleButton, OrDivider } from '@/components/google-button';
import { Button, Icon, Screen, T } from '@/components/ui';
import { colors, gradients, radius, space } from '@/lib/theme';

export default function Welcome() {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);

  return (
    <Screen>
      <View style={styles.hero}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <Icon name="flame" size={40} color="#fff" />
        </LinearGradient>
        <T variant="h1" style={{ fontSize: 40, marginTop: space.lg }}>Velvet</T>
        <T variant="muted" style={{ textAlign: 'center', maxWidth: 320, marginTop: 8 }}>
          Meet verified adults nearby. Chat, video date, share what you like, on your terms.
        </T>
      </View>

      <View style={styles.features}>
        {[
          { icon: 'shield-checkmark', text: 'ID-verified members' },
          { icon: 'videocam', text: 'Private video calls' },
          { icon: 'eye-off', text: 'Explicit content stays blurred until you opt in' },
          { icon: 'flag', text: 'Report and block anyone, anytime' },
        ].map((f) => (
          <View key={f.text} style={styles.feature}>
            <Icon name={f.icon as 'flag'} size={18} color={colors.accent} />
            <T style={{ flex: 1 }}>{f.text}</T>
          </View>
        ))}
      </View>

      <View style={styles.gate}>
        <View style={styles.gateHead}>
          <View style={styles.badge18}>
            <T style={{ color: '#fff', fontWeight: '900' }}>18+</T>
          </View>
          <T variant="h3" style={{ flex: 1 }}>Adults only</T>
        </View>
        <T variant="small">
          Velvet contains sexually explicit material. You must be at least 18 years old (or the age of majority where you live) to enter.
        </T>
        <Pressable style={styles.check} onPress={() => setConfirmed((c) => !c)} accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }}>
          <Icon name={confirmed ? 'checkbox' : 'square-outline'} size={22} color={confirmed ? colors.accent : colors.muted} />
          <T style={{ flex: 1 }}>
            I am 18 or older and I agree to the{' '}
            <Link href="/guidelines" style={{ color: colors.accent, fontWeight: '700' }}>
              community rules
            </Link>
            .
          </T>
        </Pressable>
        <GoogleButton disabled={!confirmed} />
        <OrDivider />
        <Button title="Create account with email" disabled={!confirmed} onPress={() => router.push({ pathname: '/auth', params: { mode: 'signup' } })} />
        <Button title="I already have an account" kind="secondary" disabled={!confirmed} onPress={() => router.push({ pathname: '/auth', params: { mode: 'signin' } })} />
        <Pressable onPress={() => router.replace('/guidelines')}>
          <T variant="small" style={{ textAlign: 'center', marginTop: 4 }}>
            Under 18? Please leave this site.
          </T>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: 56, paddingBottom: space.xl },
  logo: { width: 84, height: 84, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  features: { gap: 10, marginBottom: space.xl },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 14, borderRadius: radius.md },
  gate: { gap: space.md, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xl, borderWidth: 1, borderColor: colors.border },
  gateHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge18: { backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
});
