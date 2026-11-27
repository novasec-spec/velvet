import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

function useUnreadCount() {
  const { userId } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      const { count } = await supabase
        .from('vl_messages')
        .select('id', { count: 'exact', head: true })
        .neq('sender_id', userId)
        .is('read_at', null);
      setN(count ?? 0);
    };
    load();
    const ch = supabase
      .channel(`vl-unread-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vl_messages' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId]);
  return n;
}

const icon = (name: IconName, active: IconName) =>
  function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
    return <Icon name={focused ? active : name} size={24} color={color as string} />;
  };

export default function TabLayout() {
  const unread = useUnreadCount();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: Platform.OS === 'web' ? 64 : undefined,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: icon('flame-outline', 'flame') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: icon('images-outline', 'images') }} />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Chats',
          tabBarIcon: icon('chatbubbles-outline', 'chatbubbles'),
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: '#fff' },
        }}
      />
      <Tabs.Screen name="me" options={{ title: 'Me', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
