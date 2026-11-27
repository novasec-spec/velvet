import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { toast } from '@/components/feedback';
import { GoogleButton, OrDivider } from '@/components/google-button';
import { Banner, Button, Header, IconButton, Input, Screen, T } from '@/components/ui';
import { errMsg } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';

export default function Auth() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(params.mode === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit() {
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return toast('Enter a valid email.', 'error');
    if (mode !== 'reset' && password.length < 8) return toast('Password must be at least 8 characters.', 'error');
    setBusy(true);
    setNotice(null);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: e, password });
        if (error) throw error;
        if (!data.session) setNotice('Check your inbox to confirm your email, then sign in.');
      } else if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(e);
        if (error) throw error;
        setNotice('If that email has an account, a reset link is on its way.');
      }
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const title = mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Welcome back' : 'Reset password';

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />} />
      <View style={{ gap: space.lg, marginTop: space.lg }}>
        <T variant="h1">{title}</T>
        {notice ? <Banner icon="mail" text={notice} /> : null}
        {mode !== 'reset' ? (
          <>
            <GoogleButton />
            <OrDivider />
          </>
        ) : null}
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
        {mode !== 'reset' ? (
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            placeholder="At least 8 characters"
            onSubmitEditing={submit}
          />
        ) : null}
        <Button title={mode === 'signup' ? 'Sign up' : mode === 'signin' ? 'Sign in' : 'Send reset link'} onPress={submit} loading={busy} />
        {mode === 'signin' ? (
          <>
            <Button title="New here? Create an account" kind="ghost" onPress={() => setMode('signup')} />
            <Button title="Forgot password?" kind="ghost" onPress={() => setMode('reset')} />
          </>
        ) : (
          <Button title="Have an account? Sign in" kind="ghost" onPress={() => setMode('signin')} />
        )}
        <T variant="small" style={{ textAlign: 'center' }}>
          Your email is never shown on your profile.
        </T>
      </View>
    </Screen>
  );
}
