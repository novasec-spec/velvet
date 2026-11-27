import { useState } from 'react';
import { View } from 'react-native';

import { GENDERS, INTENTIONS, INTERESTS } from '@/lib/format';
import { pickImages, uploadImage } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';
import type { Gender } from '@/lib/types';

import { toast } from './feedback';
import { PhotoGrid } from './photo-grid';
import { ChipGroup, Input, Section } from './ui';

export interface ProfileDraft {
  display_name: string;
  gender: Gender | null;
  looking_for: Gender[];
  intentions: string[];
  city: string;
  bio: string;
  interests: string[];
  photo_paths: string[];
}

export function ProfileForm({ uid, draft, onChange }: { uid: string; draft: ProfileDraft; onChange: (d: ProfileDraft) => void }) {
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => onChange({ ...draft, [k]: v });

  async function addPhotos() {
    try {
      const room = 6 - draft.photo_paths.length;
      if (room <= 0) return;
      const picked = await pickImages({ multiple: true, max: room });
      if (!picked.length) return;
      setUploading(true);
      const paths: string[] = [];
      for (const img of picked.slice(0, room)) paths.push(await uploadImage(img, `${uid}/photos`));
      onChange({ ...draft, photo_paths: [...draft.photo_paths, ...paths] });
    } catch (e) {
      toast((e as Error).message ?? 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }

  function removePhoto(p: string) {
    onChange({ ...draft, photo_paths: draft.photo_paths.filter((x) => x !== p) });
    supabase.storage.from('vl-media').remove([p]);
  }

  return (
    <View style={{ gap: space.sm }}>
      <Section title="Photos">
        <PhotoGrid paths={draft.photo_paths} onAdd={addPhotos} onRemove={removePhoto} busy={uploading} />
      </Section>
      <Section title="Display name">
        <Input value={draft.display_name} onChangeText={(v) => set('display_name', v)} placeholder="What should people call you?" maxLength={40} />
      </Section>
      <Section title="I am">
        <ChipGroup options={GENDERS} value={draft.gender ? [draft.gender] : []} onChange={(v) => set('gender', v[0] ?? null)} />
      </Section>
      <Section title="Interested in">
        <ChipGroup options={GENDERS} value={draft.looking_for} onChange={(v) => set('looking_for', v)} multi />
      </Section>
      <Section title="Here for">
        <ChipGroup options={INTENTIONS} value={draft.intentions} onChange={(v) => set('intentions', v)} multi />
      </Section>
      <Section title="City / area">
        <Input value={draft.city} onChangeText={(v) => set('city', v)} placeholder="e.g. Westlands, Nairobi" maxLength={60} />
      </Section>
      <Section title="About me">
        <Input value={draft.bio} onChangeText={(v) => set('bio', v)} placeholder="Tell people what you're into" multiline maxLength={500} />
      </Section>
      <Section title="Interests (up to 12)">
        <ChipGroup
          options={INTERESTS.map((i) => ({ id: i, label: i }))}
          value={draft.interests}
          onChange={(v) => set('interests', v.slice(0, 12))}
          multi
        />
      </Section>
    </View>
  );
}
