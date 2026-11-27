import { useEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/lib/theme';

import { Icon, T } from './ui';

type Toast = { id: number; text: string; tone: 'ok' | 'error' | 'info' };
let listeners: ((t: Toast) => void)[] = [];
let seq = 1;

export function toast(text: string, tone: Toast['tone'] = 'info') {
  const t = { id: seq++, text, tone };
  listeners.forEach((l) => l(t));
}

export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const l = (t: Toast) => {
      setItems((x) => [...x, t]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== t.id)), 3200);
    };
    listeners.push(l);
    return () => {
      listeners = listeners.filter((x) => x !== l);
    };
  }, []);
  if (!items.length) return null;
  return (
    <View pointerEvents="none" style={styles.host}>
      {items.map((t) => (
        <View key={t.id} style={styles.toast}>
          <Icon
            name={t.tone === 'ok' ? 'checkmark-circle' : t.tone === 'error' ? 'alert-circle' : 'information-circle'}
            size={18}
            color={t.tone === 'ok' ? colors.success : t.tone === 'error' ? colors.danger : colors.violet}
          />
          <T style={{ flexShrink: 1 }}>{t.text}</T>
        </View>
      ))}
    </View>
  );
}

export function confirmAsync(title: string, message: string, confirmText = 'OK', destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window !== 'undefined' ? window.confirm(`${title}\n\n${message}`) : false);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, bottom: 96, alignItems: 'center', gap: 8, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 480,
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
