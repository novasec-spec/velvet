import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Header, Icon, IconButton, Screen, Section, T, type IconName } from '@/components/ui';
import { colors, space } from '@/lib/theme';

const RULES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'alert-circle', title: '18+ only, no exceptions', body: 'Anyone under 18 is banned on sight. Any sexual content involving minors is reported to the authorities.' },
  { icon: 'hand-left', title: 'Consent is everything', body: 'Only post or send images of yourself, or of adults who agreed to it. No revenge porn, hidden-camera content, deepfakes or leaked content.' },
  { icon: 'chatbubbles', title: 'Ask before you send', body: "Don't send explicit photos to people who haven't asked for them. No means no, in chat and in person." },
  { icon: 'shield', title: 'No harassment or hate', body: 'No threats, stalking, doxxing, slurs or pressuring anyone.' },
  { icon: 'cash', title: 'No selling sex or scams', body: 'No escorting, paid meetups, money requests, crypto pitches or fake profiles.' },
  { icon: 'person', title: 'Be yourself', body: "Use your own photos. Don't pretend to be someone else." },
  { icon: 'walk', title: 'Meet safely', body: 'Meet in public first, tell a friend where you are, and leave if you feel unsafe.' },
];

export default function Guidelines() {
  const router = useRouter();
  return (
    <Screen>
      <Header left={<IconButton name="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />} title="Community rules" />
      <T variant="muted">Velvet is for consenting adults. Break these rules and your account is removed.</T>
      <View style={{ gap: space.md, marginTop: space.lg }}>
        {RULES.map((r) => (
          <View key={r.title} style={{ flexDirection: 'row', gap: 12 }}>
            <Icon name={r.icon} size={22} color={colors.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontWeight: '700' }}>{r.title}</T>
              <T variant="small">{r.body}</T>
            </View>
          </View>
        ))}
      </View>
      <Section title="Reporting">
        <T variant="small">
          Use the flag icon on any profile, post, comment or message (long-press a message). Reports of underage or non-consensual content hide that content immediately while we review it.
        </T>
      </Section>
      <Section title="Takedown requests">
        <T variant="small">
          If an intimate image of you was posted without your consent, report it from the app and it's hidden straight away. If you don't have an account, email {process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'the support address listed on the site'} with a description of the content.
        </T>
      </Section>
      <Section title="Under 18?">
        <T variant="small">This site isn't for you. Please close it now.</T>
      </Section>
    </Screen>
  );
}
