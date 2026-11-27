import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/feedback';
import { Splash } from '@/components/splash';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CallsProvider } from '@/lib/calls';
import { NotificationsProvider } from '@/lib/notifications';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.border },
};

function Gate() {
  const { ready, session, profile, profileLoaded, profileError, refreshProfile, signOut } = useAuth();
  const signedIn = !!session;
  const onboarded = signedIn && !!profile;
  const loading = !ready || (signedIn && !profileLoaded);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return <Splash message={signedIn ? 'Loading your profile…' : undefined} />;
  if (signedIn && profileError && !profile)
    return <Splash error={`We couldn't load your profile. Check your connection.\n(${profileError})`} onRetry={refreshProfile} onSignOut={signOut} />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="auth" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="profile/[id]" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="call/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="post/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="post/[id]" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="verify" />
        <Stack.Screen name="premium" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="admin" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="views" />
        <Stack.Screen name="album" />
        <Stack.Screen name="likes" />
      </Stack.Protected>
      <Stack.Screen name="guidelines" />
      <Stack.Screen name="oauth" options={{ animation: 'fade' }} />
      <Stack.Screen name="index" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <AuthProvider>
          <NotificationsProvider>
            <CallsProvider>
              <Gate />
              <ToastHost />
            </CallsProvider>
          </NotificationsProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
