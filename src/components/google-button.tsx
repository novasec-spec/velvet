import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { errMsg } from '@/lib/format';
import { signInWithGoogle } from '@/lib/oauth';
import { colors, radius } from '@/lib/theme';

import { toast } from './feedback';
import { Icon } from './ui';

export function GoogleButton({ disabled, label = 'Continue with Google' }: { disabled?: boolean; label?: string }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={go}
      disabled={disabled || busy}
      style={({ pressed }) => [styles.btn, { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }]}>
      <View style={styles.inner}>
        {busy ? <ActivityIndicator color="#1f1f1f" /> : <Icon name="logo-google" size={18} color="#1f1f1f" />}
        <Text style={styles.text}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function OrDivider() {
  return (
    <View style={styles.or}>
      <View style={styles.line} />
      <Text style={{ color: colors.faint, fontSize: 12, fontWeight: '700' }}>OR</Text>
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { borderRadius: radius.pill, backgroundColor: '#fff' },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 20 },
  text: { color: '#1f1f1f', fontSize: 16, fontWeight: '700' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
});
