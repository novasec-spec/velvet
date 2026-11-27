import { Pressable, StyleSheet, View } from 'react-native';

import { MediaImage } from './media-image';
import { Icon, T } from './ui';

import { colors, radius } from '@/lib/theme';

/** Editable grid of up to 6 profile photos. First one is the main photo. */
export function PhotoGrid({
  paths,
  onAdd,
  onRemove,
  busy,
}: {
  paths: string[];
  onAdd: () => void;
  onRemove: (path: string) => void;
  busy?: boolean;
}) {
  const slots = Array.from({ length: 6 }, (_, i) => paths[i] ?? null);
  return (
    <View style={styles.grid}>
      {slots.map((p, i) => (
        <View key={p ?? `empty-${i}`} style={styles.cell}>
          {p ? (
            <>
              <MediaImage path={p} style={StyleSheet.absoluteFill} />
              {i === 0 ? (
                <View style={styles.mainTag}>
                  <T variant="small" style={{ color: '#fff', fontWeight: '700' }}>Main</T>
                </View>
              ) : null}
              <Pressable style={styles.remove} onPress={() => onRemove(p)} accessibilityLabel="Remove photo">
                <Icon name="close" size={14} color="#fff" />
              </Pressable>
            </>
          ) : (
            <Pressable style={styles.add} onPress={onAdd} disabled={busy} accessibilityLabel="Add photo">
              <Icon name={busy && i === paths.length ? 'hourglass' : 'add'} size={26} color={colors.accent} />
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.5%', aspectRatio: 0.78, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  add: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md },
  remove: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  mainTag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
});
