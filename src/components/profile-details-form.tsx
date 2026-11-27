import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BODY_TYPES, DRINKING, LANGUAGES, opts, PROMPT_QUESTIONS, RELATIONSHIP, SMOKING } from '@/lib/format';
import { colors, radius, space } from '@/lib/theme';
import type { Prompt } from '@/lib/types';

import { Button, ChipGroup, Icon, IconButton, Input, Section, T } from './ui';

export interface DetailsDraft {
  pronouns: string;
  height_cm: string; // text input, parsed on save
  body_type: string;
  relationship_status: string;
  languages: string[];
  drinking: string;
  smoking: string;
  prompts: Prompt[];
}

const single = (v: string) => (v ? [v] : []);

/** Extra profile details + Q&A prompts (shown in Edit profile, not in the first onboarding step). */
export function ProfileDetailsForm({ draft, onChange }: { draft: DetailsDraft; onChange: (d: DetailsDraft) => void }) {
  const set = <K extends keyof DetailsDraft>(k: K, v: DetailsDraft[K]) => onChange({ ...draft, [k]: v });
  const [picking, setPicking] = useState<number | null>(null); // index of prompt being chosen (or prompts.length for new)

  function setPrompt(i: number, p: Prompt) {
    const next = [...draft.prompts];
    next[i] = p;
    set('prompts', next.slice(0, 3));
  }

  return (
    <View style={{ gap: space.sm }}>
      <Section title="Prompts (up to 3)">
        <View style={{ gap: space.sm }}>
          {draft.prompts.map((p, i) => (
            <View key={`${p.q}-${i}`} style={styles.prompt}>
              <Pressable onPress={() => setPicking(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T style={{ fontWeight: '700', flex: 1, color: colors.accent }}>{p.q}</T>
                <Icon name="swap-horizontal" size={16} color={colors.faint} />
              </Pressable>
              <Input value={p.a} onChangeText={(a) => setPrompt(i, { ...p, a })} placeholder="Your answer" multiline maxLength={200} />
              <Button small kind="ghost" icon="trash-outline" title="Remove" onPress={() => set('prompts', draft.prompts.filter((_, j) => j !== i))} />
            </View>
          ))}
          {draft.prompts.length < 3 ? (
            <Button kind="secondary" icon="add" title="Add a prompt" onPress={() => setPicking(draft.prompts.length)} />
          ) : null}
        </View>
      </Section>

      <Section title="Pronouns">
        <Input value={draft.pronouns} onChangeText={(v) => set('pronouns', v)} placeholder="e.g. she/her" maxLength={30} />
      </Section>
      <Section title="Height (cm)">
        <Input value={draft.height_cm} onChangeText={(v) => set('height_cm', v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="e.g. 175" />
      </Section>
      <Section title="Body type">
        <ChipGroup options={opts(BODY_TYPES)} value={single(draft.body_type)} onChange={(v) => set('body_type', v[0] === draft.body_type ? '' : (v[0] ?? ''))} />
      </Section>
      <Section title="Relationship status">
        <ChipGroup options={opts(RELATIONSHIP)} value={single(draft.relationship_status)} onChange={(v) => set('relationship_status', v[0] ?? '')} />
      </Section>
      <Section title="Languages">
        <ChipGroup options={opts(LANGUAGES)} value={draft.languages} onChange={(v) => set('languages', v.slice(0, 8))} multi />
      </Section>
      <Section title="Drinking">
        <ChipGroup options={opts(DRINKING)} value={single(draft.drinking)} onChange={(v) => set('drinking', v[0] ?? '')} />
      </Section>
      <Section title="Smoking">
        <ChipGroup options={opts(SMOKING)} value={single(draft.smoking)} onChange={(v) => set('smoking', v[0] ?? '')} />
      </Section>

      <Modal visible={picking !== null} transparent animationType="slide" onRequestClose={() => setPicking(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
              <T variant="h2" style={{ flex: 1 }}>Pick a prompt</T>
              <IconButton name="close" onPress={() => setPicking(null)} />
            </View>
            <ScrollView>
              {PROMPT_QUESTIONS.filter((q) => !draft.prompts.some((p, j) => p.q === q && j !== picking)).map((q) => (
                <Pressable
                  key={q}
                  style={styles.pickRow}
                  onPress={() => {
                    if (picking === null) return;
                    const existing = draft.prompts[picking];
                    setPrompt(picking, { q, a: existing?.a ?? '' });
                    setPicking(null);
                  }}>
                  <T style={{ flex: 1 }}>{q}</T>
                  <Icon name="chevron-forward" size={16} color={colors.faint} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function detailsFromProfile(p: {
  pronouns?: string;
  height_cm?: number | null;
  body_type?: string;
  relationship_status?: string;
  languages?: string[];
  drinking?: string;
  smoking?: string;
  prompts?: Prompt[];
}): DetailsDraft {
  return {
    pronouns: p.pronouns ?? '',
    height_cm: p.height_cm ? String(p.height_cm) : '',
    body_type: p.body_type ?? '',
    relationship_status: p.relationship_status ?? '',
    languages: p.languages ?? [],
    drinking: p.drinking ?? '',
    smoking: p.smoking ?? '',
    prompts: p.prompts ?? [],
  };
}

/** Turns the form into a DB patch; returns an error message if something is invalid. */
export function detailsToPatch(d: DetailsDraft): { patch?: Record<string, unknown>; error?: string } {
  const h = d.height_cm ? Number(d.height_cm) : null;
  if (h !== null && (h < 120 || h > 230)) return { error: 'Height must be between 120 and 230 cm.' };
  const prompts = d.prompts.map((p) => ({ q: p.q, a: p.a.trim() })).filter((p) => p.a.length > 0).slice(0, 3);
  return {
    patch: {
      pronouns: d.pronouns.trim(),
      height_cm: h,
      body_type: d.body_type,
      relationship_status: d.relationship_status,
      languages: d.languages,
      drinking: d.drinking,
      smoking: d.smoking,
      prompts,
    },
  };
}

const styles = StyleSheet.create({
  prompt: { gap: 8, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, maxHeight: '80%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
});
