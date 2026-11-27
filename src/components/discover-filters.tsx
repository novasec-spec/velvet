import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { GENDERS } from '@/lib/format';
import { colors, radius, space } from '@/lib/theme';
import type { DiscoverPrefs, Gender } from '@/lib/types';

import { Button, Chip, ChipGroup, IconButton, T, ToggleRow } from './ui';

const DISTANCES: (number | null)[] = [null, 5, 10, 25, 50, 100, 300];

function Stepper({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <View style={styles.stepper}>
      <T variant="small">{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton name="remove" onPress={() => onChange(Math.max(min, value - 1))} label={`Decrease ${label}`} />
        <T variant="h3" style={{ minWidth: 30, textAlign: 'center' }}>{value}</T>
        <IconButton name="add" onPress={() => onChange(Math.min(max, value + 1))} label={`Increase ${label}`} />
      </View>
    </View>
  );
}

export function DiscoverFilters({
  visible,
  prefs,
  hasLocation,
  onEnableLocation,
  onClose,
  onApply,
}: {
  visible: boolean;
  prefs: DiscoverPrefs;
  hasLocation: boolean;
  onEnableLocation: () => void;
  onClose: () => void;
  onApply: (p: DiscoverPrefs) => void;
}) {
  const [p, setP] = useState<DiscoverPrefs>(prefs);
  const ageMin = p.age_min ?? 18;
  const ageMax = p.age_max ?? 60;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={() => setP(prefs)}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="h2" style={{ flex: 1 }}>Filters</T>
            <IconButton name="close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ gap: space.lg, paddingVertical: space.md }}>
            <View style={{ gap: 8 }}>
              <T variant="label">Show me</T>
              <ChipGroup options={GENDERS} value={(p.genders ?? []) as Gender[]} onChange={(v) => setP({ ...p, genders: v })} multi />
              <T variant="small">Leave empty to see everyone.</T>
            </View>

            <View style={{ gap: 8 }}>
              <T variant="label">Age</T>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Stepper label="From" value={ageMin} min={18} max={ageMax} onChange={(v) => setP({ ...p, age_min: v })} />
                <Stepper label="To" value={ageMax} min={ageMin} max={99} onChange={(v) => setP({ ...p, age_max: v })} />
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <T variant="label">Distance</T>
              {hasLocation ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {DISTANCES.map((d) => (
                    <Chip key={String(d)} label={d ? `${d} km` : 'Any'} selected={(p.max_km ?? null) === d} onPress={() => setP({ ...p, max_km: d })} />
                  ))}
                </View>
              ) : (
                <Button kind="secondary" icon="location" title="Turn on location to filter by distance" onPress={onEnableLocation} />
              )}
            </View>

            <View style={{ gap: 8 }}>
              <ToggleRow icon="shield-checkmark" title="Verified only" value={!!p.verified_only} onChange={(v) => setP({ ...p, verified_only: v })} />
              <ToggleRow icon="ellipse" title="Online now" value={!!p.online_only} onChange={(v) => setP({ ...p, online_only: v })} />
              <ToggleRow icon="flash" title="Available now" subtitle="Free to meet in the next few hours" value={!!p.available_only} onChange={(v) => setP({ ...p, available_only: v })} />
            </View>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button kind="secondary" title="Reset" style={{ flex: 1 }} onPress={() => setP({})} />
            <Button title="Apply" style={{ flex: 2 }} onPress={() => onApply(p)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  stepper: { flex: 1, gap: 6, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center' },
});
