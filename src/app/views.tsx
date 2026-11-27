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

export default function Views() {
  const router = useRouter();
  const { me, uid } = useMe();
  const premium = isPremium(me);
  const [count, setCount] = useState<number | null>(null);
  const [people, setPeople] = useState<(Profile & { at?: string })[]>([]);

  const load = useCallback(async () => {
    const { data: c } = await supabase.rpc('vl_views_count');
    setCount((c as number) ?? 0);
    if (!premium) {
      // placeholders so the locked grid has shape
      setPeople(Array.from({ length: Math.min((c as number) ?? 0, 9) }, (_, i) => ({ id: `locked-${i}`, avatar_path: null } as unknown as Profile)));
      return;
    }
    const { data } = await supabase
      .from('vl_profile_views')
      .select('viewed_at, viewer:vl_profiles!vl_profile_views_viewer_id_fkey(*)')
      .eq('viewed_id', uid)
      .order('viewed_at', { ascending: false })
      .limit(60);
    setPeople(
      ((data ?? []) as unknown as { viewed_at: string; viewer: Profile | null }[])
        .filter((r) => r.viewer)
        .map((r) => ({ ...(r.viewer as Profile), at: r.viewed_at })),
    );
  }, [uid, premium]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/me'))} />} title="Who viewed me" />
      {count === null ? (
        <Loading />
      ) : count === 0 ? (
        <Empty
          icon="eye"
          title="No views yet"
          body="Complete your profile and post something to get noticed."
          action={<Button title="Improve my profile" onPress={() => router.push('/edit-profile')} />}
        />
      ) : (
        <View style={{ gap: space.md }}>
          <T variant="muted">
            {count} {count === 1 ? 'person' : 'people'} viewed your profile in the last 30 days.
          </T>
          {!premium ? (
            <Banner
              icon="diamond"
              tone="gold"
              text="See exactly who checked you out with Premium."
              action={<Button small kind="gold" title="Unlock" onPress={() => router.push('/premium')} />}
            />
          ) : null}
          <PeopleGrid people={people} locked={!premium} />
        </View>
      )}
    </Screen>
  );
}
