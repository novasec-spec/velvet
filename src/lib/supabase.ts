import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Public client config. The publishable key is designed to ship inside the app (RLS protects the data),
// so it lives here as a default; .env / CI variables can still override it.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://xdrvffeaefrwsvbzejoy.supabase.co';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_-biS9P22L6VTGgS6jEsSYw_uigrOAF4';

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    // PKCE so Google sign-in works the same on web and in the Android app
    flowType: 'pkce',
  },
});

// Keep the session fresh only while the app is in the foreground (native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export const MEDIA_BUCKET = 'vl-media';
export const VERIFY_BUCKET = 'vl-verification';
