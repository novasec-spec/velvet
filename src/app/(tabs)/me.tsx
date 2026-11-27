import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { BellButton } from '@/components/bell-button';
import { GettingStarted, inviteFriends } from '@/components/getting-started';
import { Avatar, Banner, Button, Header, IconButton, LinkRow, Pill, PremiumBadge, Screen, Section, T, VerifiedBadge } from '@/components/ui';
import { useMe } from '@/lib/auth';
import { ageFrom, isAvailable, isPremium, isVerified, profileCompleteness } from '@/lib/format';
import { useNotifications } from '@/lib/notifications';
import { colors, radius, space } from '@/lib/theme';

export default function Me() {
  const router = useRouter();
  const { me, refreshProfile } = useMe();
  const { unread } = useNotifications();

  useFocusEffect(
    useCallback(() => {
      refreshProfile();
    }, [refreshProfile]),
  );

  if (!me) return null;
  const premium = isPremium(me);
  const verified = isVerified(me);

  return (
    <Screen>
      <Header
        left={<BellButton />}
        title="Me"
        right={<IconButton name="settings" onPress={() => router.push('/settings')} label="Settings" />}
      />
      <View style={styles.hero}>
        <Avatar path={me.avatar_path} size={104} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md }}>
          <T variant="h2">{me.display_name}, {ageFrom(me.birthdate)}</T>
          {verified ? <VerifiedBadge size={20} /> : null}
          {premium ? <PremiumBadge size={17} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          {premium ? (
            <Pill label={`Premium until ${new Date(me.premium_until!).toLocaleDateString()}`} icon="diamond" color={colors.gold} bg={colors.goldSoft} />
          ) : (
            <Pill label="Free plan" />
          )}
          <Pill
            label={verified ? 'Verified' : me.verification_status === 'pending' ? 'Verification pending' : 'Not verified'}
            icon="shield-checkmark"
            color={verified ? colors.violet : colors.muted}
            bg={verified ? colors.violetSoft : colors.surface2}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg, alignSelf: 'stretch' }}>
          <Button title="Edit profile" icon="create" kind="secondary" onPress={() => router.push('/edit-profile')} style={{ flex: 1 }} />
          <Button title="View" icon="eye" kind="secondary" onPress={() => router.push(`/profile/${me.id}`)} style={{ flex: 1 }} />
        </View>
      </View>

      <View style={styles.meter}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>Profile strength</T>
          <T style={{ fontWeight: '700', color: colors.accent }}>{profileCompleteness(me).pct}%</T>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${profileCompleteness(me).pct}%` }]} />
        </View>
        {profileCompleteness(me).missing[0] ? (
          <T variant="small">Next: {profileCompleteness(me).missing[0].label}</T>
        ) : (
          <T variant="small">Your profile is complete.</T>
        )}
      </View>

      {me.under_review ? (
        <Banner icon="alert-circle" tone="warn" text="Your profile is hidden while our team reviews a report. You'll be back once it's cleared." />
      ) : null}

      {!premium ? (
        <View style={styles.promo}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <PremiumBadge size={20} />
            <T variant="h3">Velvet Premium</T>
          </View>
          <T variant="small" style={{ color: colors.text }}>
            Unlimited likes, see who likes you, message anyone, boosts, incognito. Pay with M-Pesa.
          </T>
          <Button title="See plans" kind="gold" onPress={() => router.push('/premium')} />
        </View>
      ) : null}

      {profileCompleteness(me).pct < 100 ? (
        <Section title="Get started">
          <GettingStarted compact />
        </Section>
      ) : null}

      <Section title="Activity">
        <View style={{ gap: 8 }}>
          <LinkRow icon="notifications" title="Notifications" subtitle={unread ? `${unread} new` : 'Likes, matches, comments'} onPress={() => router.push('/notifications')} />
          <LinkRow icon="heart" title="Likes you" subtitle={premium ? 'See who liked you' : 'Premium'} onPress={() => router.push(premium ? '/likes' : '/premium')} />
          <LinkRow icon="eye" title="Who viewed me" onPress={() => router.push('/views')} />
          <LinkRow icon="lock-closed" title="Private album" subtitle="Photos only approved matches can see" onPress={() => router.push('/album')} />
          <LinkRow icon="flash" title={isAvailable(me) ? 'You are available now' : 'Free tonight?'} subtitle="Show as available to meet" onPress={() => router.push('/discover')} />
          <LinkRow icon="share-social" title="Invite friends" onPress={inviteFriends} />
        </View>
      </Section>

      <Section title="Account">
        <View style={{ gap: 8 }}>
          {!verified ? (
            <LinkRow
              icon="shield-checkmark"
              title={me.verification_status === 'pending' ? 'Verification under review' : me.verification_status === 'rejected' ? 'Verification rejected: try again' : 'Verify your ID'}
              subtitle="Unlocks photo posts, photo DMs and video calls"
              onPress={() => router.push('/verify')}
            />
          ) : null}
          <LinkRow icon="add-circle" title="New post" onPress={() => router.push('/post/new')} />
          <LinkRow icon="diamond" title={premium ? 'Manage Premium' : 'Get Premium'} onPress={() => router.push('/premium')} />
          <LinkRow icon="options" title="Settings & privacy" onPress={() => router.push('/settings')} />
          <LinkRow icon="document-text" title="Community rules" onPress={() => router.push('/guidelines')} />
          {me.role === 'admin' ? <LinkRow icon="hammer" title="Moderation" subtitle="Reports and ID checks" onPress={() => router.push('/admin')} /> : null}
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  meter: { gap: 8, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: space.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  hero: { alignItems: 'center', paddingVertical: space.lg },
  promo: { gap: space.sm, marginTop: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: 'rgba(245,185,66,0.35)' },
});
