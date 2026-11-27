import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { Avatar, Button, Empty, Header, Icon, IconButton, Loading, Screen, T, type IconName } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isPremium, timeAgo } from '@/lib/format';
import { fetchNotifications, useNotifications } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { AppNotification } from '@/lib/types';

const META: Record<AppNotification['kind'], { icon: IconName; color: string }> = {
  like: { icon: 'heart', color: colors.accent },
  super: { icon: 'star', color: colors.gold },
  match: { icon: 'flame', color: colors.accent },
  comment: { icon: 'chatbubble', color: colors.violet },
  post_like: { icon: 'heart-circle', color: colors.accent },
  album_request: { icon: 'lock-closed', color: colors.violet },
  album_granted: { icon: 'lock-open', color: colors.success },
  verification: { icon: 'shield-checkmark', color: colors.violet },
  payment: { icon: 'diamond', color: colors.gold },
  system: { icon: 'information-circle', color: colors.muted },
};

function text(n: AppNotification) {
  const who = n.actor?.display_name ?? 'Someone';
  switch (n.kind) {
    case 'like':
      return 'Someone liked you';
    case 'super':
      return 'Someone super liked you';
    case 'match':
      return `You matched with ${who}`;
    case 'comment':
      return `${who} commented: ${n.body}`;
    case 'post_like':
      return `${who} liked your post`;
    case 'album_request':
      return `${who} asked to see your private album`;
    case 'album_granted':
      return `${who} shared their private album with you`;
    default:
      return n.body || 'Update';
  }
}

export default function Notifications() {
  const router = useRouter();
  const { me, uid } = useMe();
  const { markAllRead } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchNotifications(uid));
      markAllRead();
    } catch (e) {
      toast(errMsg(e), 'error');
      setItems([]);
    }
  }, [uid, markAllRead]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function open(n: AppNotification) {
    switch (n.kind) {
      case 'like':
      case 'super':
        return router.push(isPremium(me) ? '/likes' : '/premium');
      case 'match':
        return n.ref_id ? router.push(`/chat/${n.ref_id}`) : undefined;
      case 'comment':
      case 'post_like':
        return n.ref_id ? router.push(`/post/${n.ref_id}`) : undefined;
      case 'album_request':
        return router.push('/album');
      case 'album_granted':
        return n.actor_id ? router.push(`/profile/${n.actor_id}`) : undefined;
      case 'verification':
        return router.push('/verify');
      case 'payment':
        return router.push('/premium');
    }
  }

  async function clearAll() {
    const { error } = await supabase.from('vl_notifications').delete().eq('user_id', uid);
    if (error) return toast(errMsg(error), 'error');
    setItems([]);
  }

  return (
    <Screen scroll={false}>
      <Header
        left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />}
        title="Notifications"
        right={items?.length ? <Button small kind="ghost" title="Clear" onPress={clearAll} /> : undefined}
      />
      {items === null ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ gap: 6, paddingBottom: 40 }}
          renderItem={({ item: n }) => {
            const m = META[n.kind] ?? META.system;
            return (
              <Pressable onPress={() => open(n)} style={({ pressed }) => [styles.row, !n.read_at && styles.unread, pressed && { opacity: 0.8 }]}>
                {n.actor ? (
                  <View>
                    <Avatar path={n.actor.avatar_path} size={44} />
                    <View style={[styles.kindDot, { backgroundColor: m.color }]}>
                      <Icon name={m.icon} size={11} color="#fff" />
                    </View>
                  </View>
                ) : (
                  <View style={[styles.iconWrap, { backgroundColor: colors.surface3 }]}>
                    <Icon name={m.icon} size={20} color={m.color} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <T numberOfLines={2}>{text(n)}</T>
                  <T variant="small">{timeAgo(n.created_at)}</T>
                </View>
                {(n.kind === 'like' || n.kind === 'super') && !isPremium(me) ? <Icon name="lock-closed" size={16} color={colors.gold} /> : null}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Empty icon="notifications" title="All quiet" body="Likes, matches, comments and album requests show up here." />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface },
  unread: { borderLeftWidth: 3, borderLeftColor: colors.accent },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  kindDot: { position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
});
