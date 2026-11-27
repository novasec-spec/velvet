import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { toast } from '@/components/feedback';
import { Banner, Button, Chip, Header, Icon, IconButton, Input, PremiumBadge, Screen, Section, T } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { errMsg, isPremium, normaliseKePhone } from '@/lib/format';
import { PLANS, PREMIUM_PERKS } from '@/lib/plans';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { Payment, PlanId } from '@/lib/types';

type Method = 'mpesa' | 'checkout';

export default function Premium() {
  const router = useRouter();
  const { me, refreshProfile } = useMe();
  const [plan, setPlan] = useState<PlanId>('month');
  const [method, setMethod] = useState<Method>('mpesa');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null); // payment id being polled
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const premium = isPremium(me);

  useEffect(() => () => {
    if (poll.current) clearInterval(poll.current);
  }, []);

  function startPolling(paymentId: string) {
    setWaiting(paymentId);
    let tries = 0;
    if (poll.current) clearInterval(poll.current);
    poll.current = setInterval(async () => {
      tries++;
      const { data } = await supabase.functions.invoke('vl-payments', { body: { action: 'status', payment_id: paymentId } });
      const p = (data as { payment?: Payment } | null)?.payment;
      if (p?.status === 'paid') {
        clearInterval(poll.current!);
        setWaiting(null);
        await refreshProfile();
        toast('Welcome to Premium!', 'ok');
      } else if (p?.status === 'failed') {
        clearInterval(poll.current!);
        setWaiting(null);
        toast(p.failed_reason || 'Payment failed or was cancelled.', 'error');
      } else if (tries > 40) {
        clearInterval(poll.current!);
        setWaiting(null);
        toast("We haven't seen the payment yet. If you paid, Premium will turn on automatically.", 'info');
      }
    }, 4000);
  }

  async function pay() {
    let msisdn: string | null = null;
    if (method === 'mpesa' && phone.trim()) {
      msisdn = normaliseKePhone(phone);
      if (!msisdn) return toast('Enter a valid Safaricom number, e.g. 0712 345 678.', 'error');
    }
    setBusy(true);
    try {
      const redirect = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin + '/premium' : 'velvet://premium';
      const { data, error } = await supabase.functions.invoke('vl-payments', {
        body: { action: 'create', plan, method, phone: msisdn, redirect_url: redirect },
      });
      if (error) {
        const ctx = (error as { context?: Response }).context;
        const detail = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
        throw new Error(detail?.error ?? error.message);
      }
      const res = data as { payment_id: string; checkout_url?: string; mode?: 'stk' | 'checkout' };
      if (res.checkout_url) {
        // IntaSend hosted checkout: M-Pesa, card or bank on IntaSend's secure page
        toast('Complete the payment on the IntaSend page. Premium turns on automatically.', 'info');
        if (Platform.OS === 'web') window.open(res.checkout_url, '_blank');
        else await WebBrowser.openBrowserAsync(res.checkout_url);
      } else {
        toast('Check your phone and enter your M-Pesa PIN.', 'info');
      }
      startPolling(res.payment_id);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function boost() {
    const { error } = await supabase.rpc('vl_boost');
    if (error) return toast(errMsg(error), 'error');
    await refreshProfile();
    toast("Boosted! You're at the front of Discover for 30 minutes.", 'ok');
  }

  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => router.back()} />} title="Premium" />
      <View style={{ alignItems: 'center', gap: 8, marginBottom: space.md }}>
        <View style={styles.crown}>
          <PremiumBadge size={34} />
        </View>
        <T variant="h1">Velvet Premium</T>
        {premium ? (
          <T variant="muted">Active until {new Date(me.premium_until!).toLocaleString()}</T>
        ) : (
          <T variant="muted" style={{ textAlign: 'center' }}>Get noticed faster and skip the waiting.</T>
        )}
      </View>

      {premium ? (
        <View style={{ gap: space.sm }}>
          <Button title="Boost me now" kind="gold" icon="flash" onPress={boost} />
          <T variant="small" style={{ textAlign: 'center' }}>One 30-minute boost every 24 hours. Buying again extends your Premium.</T>
        </View>
      ) : null}

      <Section title="What you get">
        <View style={{ gap: 8 }}>
          {PREMIUM_PERKS.map((p) => (
            <View key={p.title} style={styles.perk}>
              <Icon name={p.icon as 'star'} size={20} color={colors.gold} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{p.title}</T>
                <T variant="small">{p.body}</T>
              </View>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Choose a plan">
        <View style={{ gap: 8 }}>
          {PLANS.map((p) => (
            <Pressable key={p.id} onPress={() => setPlan(p.id)} style={[styles.plan, plan === p.id && { borderColor: colors.gold, backgroundColor: colors.goldSoft }]}>
              <Icon name={plan === p.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={plan === p.id ? colors.gold : colors.faint} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{p.label}</T>
                <T variant="small">{p.per}</T>
              </View>
              {p.note ? <T variant="small" style={{ color: colors.gold, fontWeight: '700' }}>{p.note}</T> : null}
              <T variant="h3">KES {p.price.toLocaleString()}</T>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="Pay with">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="M-Pesa" icon="phone-portrait" selected={method === 'mpesa'} onPress={() => setMethod('mpesa')} />
          <Chip label="Card / other" icon="card" selected={method === 'checkout'} onPress={() => setMethod('checkout')} />
        </View>
        {method === 'mpesa' ? (
          <>
            <Input label="M-Pesa number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="0712 345 678" autoComplete="tel" />
            <T variant="small">You'll confirm on IntaSend's secure page, then get the M-Pesa prompt on your phone.</T>
          </>
        ) : (
          <T variant="small">You'll be taken to a secure IntaSend checkout page.</T>
        )}
      </Section>

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        {waiting ? (
          <Banner icon="time" tone="gold" text="Waiting for payment confirmation…" />
        ) : null}
        <Button
          title={`Pay KES ${PLANS.find((p) => p.id === plan)!.price.toLocaleString()}`}
          kind="gold"
          icon="lock-closed"
          onPress={pay}
          loading={busy}
          disabled={!!waiting}
        />
        <T variant="small" style={{ textAlign: 'center' }}>
          One-off payment, no auto-renewal. Payments are processed by IntaSend.
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  crown: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center', marginTop: space.md },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
