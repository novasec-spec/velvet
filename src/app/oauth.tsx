import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Splash } from '@/components/splash';
import { useAuth } from '@/lib/auth';
import { finishOAuthFromUrl } from '@/lib/oauth';

/** Landing page after Google sign-in (web: /oauth?code=..., app: velvet://oauth?code=...). */
export default function OAuthCallback() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const [error, setError] = useState<string | null>(params.error_description ?? params.error ?? null);

  useEffect(() => {
    if (session || error) return;
    const url = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : `velvet://oauth?code=${params.code ?? ''}`;
    finishOAuthFromUrl(url).catch((e) => setError((e as Error).message));
    const t = setTimeout(() => setError((cur) => cur ?? 'Sign-in took too long. Please try again.'), 20000);
    return () => clearTimeout(t);
  }, [session, error, params.code]);

  if (session) return <Redirect href="/" />;
  if (error) return <Splash error={error} onRetry={() => setError(null)} />;
  return <Splash message="Signing you in…" />;
}
