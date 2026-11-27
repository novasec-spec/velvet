import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { PeopleGrid } from '@/components/people-grid';
import { Banner, Button, Empty, Header, IconButton, Loading, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { isPremium } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function Likes() {
  const router = useRouter();
  const { me, uid } = useMe();
  const premium = isPremium(me);
  const [count, setCount] = useState<number | null>(null);
  const [people, setPeople] = useState<(Profile & { at?: string; kind?: string })[]>([]);

  const load = useCallback(async () => {
    const { data: c } = await supabase.rpc('vl_likes_received_count');
    setCount((c as number) ?? 0);
    if (!premium) {
      setPeople(Array.from({ length: Math.min((c as number) ?? 0, 9) }, (_, i) => ({ id: `locked-${i}`, avatar_path: null } as unknown as Profile)));
      return;
    }
    const { data } = await supabase
      .from('vl_likes')
      .select('kind, created_at, liker:vl_profiles!vl_likes_liker_id_fkey(*)')
      .eq('likee_id', uid)
      .neq('kind', 'pass')
      .order('created_at', { ascending: false })
      .limit(90);
    setPeople(
      ((data ?? []) as unknown as { kind: string; created_at: string; liker: Profile | null }[])
        .filter((r) => r.liker)
        .map((r) => ({ ...(r.liker as Profile), at: r.created_at, kind: r.kind })),
    );
  }, [uid, premium]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />} title="Likes you" />
      {count === null ? (
        <Loading />
      ) : count === 0 && !people.length ? (
        <Empty icon="heart" title="No likes yet" body="Keep your profile fresh and turn on 'Free tonight' to get noticed." />
      ) : (
        <View style={{ gap: space.md }}>
          <T variant="muted">Like them back to match instantly.</T>
          {!premium ? (
            <Banner icon="diamond" tone="gold" text={`${count} ${count === 1 ? 'person likes' : 'people like'} you. Unlock with Premium.`} action={<Button small kind="gold" title="Unlock" onPress={() => router.push('/premium')} />} />
          ) : null}
          <PeopleGrid people={people} locked={!premium} subtitle={(p) => ((p as { kind?: string }).kind === 'super' ? 'Super liked you' : 'Liked you')} />
        </View>
      )}
    </Screen>
  );
}
