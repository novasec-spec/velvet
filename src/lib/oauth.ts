import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

/** Where Google sends people back to: /oauth on the website, velvet://oauth in the app. */
export function oauthRedirectUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/oauth`;
  return Linking.createURL('oauth');
}

/**
 * Google sign-in through Supabase Auth (Google is already enabled on this Supabase project).
 * Web: full-page redirect, the /oauth screen finishes it.
 * Android: opens an auth browser, then exchanges the returned code for a session.
 */
export async function signInWithGoogle(): Promise<{ cancelled?: boolean }> {
  const redirectTo = oauthRedirectUrl();
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
    return {};
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('Could not start Google sign-in.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return { cancelled: true };
  await finishOAuthFromUrl(result.url);
  return {};
}

/** Exchanges ?code=... (PKCE) from a redirect URL. Safe to call twice. */
export async function finishOAuthFromUrl(url: string) {
  const parsed = Linking.parse(url);
  const params = (parsed.queryParams ?? {}) as Record<string, string | undefined>;
  if (params.error_description || params.error) {
    throw new Error(params.error_description || params.error || 'Sign-in failed.');
  }
  const code = params.code;
  if (!code) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) return; // already exchanged (e.g. by detectSessionInUrl on web)
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw error;
}
