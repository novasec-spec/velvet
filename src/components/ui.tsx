import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSignedUrl } from '@/lib/media';
import { colors, gradients, MAX_WIDTH, radius, space } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

// ---------- Layout ----------
export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['top'],
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: StyleProp<ViewStyle>;
}) {
  const inner = <View style={[styles.inner, padded && { paddingHorizontal: space.lg }, style]}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={Platform.OS === 'web' ? [] : edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

export function Header({ title, left, right }: { title?: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>{left}</View>
      {title ? (
        <T variant="h3" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function IconButton({
  name,
  onPress,
  color = colors.text,
  size = 22,
  bg = colors.surface2,
  label,
  disabled,
}: {
  name: IconName;
  onPress?: () => void;
  color?: string;
  size?: number;
  bg?: string;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? name}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <Icon name={name} size={size} color={color} />
    </Pressable>
  );
}

// ---------- Text ----------
type Variant = 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label' | 'muted';
export function T({
  children,
  variant = 'body',
  style,
  numberOfLines,
  color,
}: {
  children: ReactNode;
  variant?: Variant;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  color?: string;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[textStyles[variant], color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

// ---------- Buttons ----------
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const fg = kind === 'primary' || kind === 'gold' ? '#fff' : kind === 'danger' ? colors.danger : colors.text;
  const content = (
    <View style={[styles.btnInner, small && { paddingVertical: 9, paddingHorizontal: 14 }]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
          <Text style={[styles.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        kind === 'secondary' && { backgroundColor: colors.surface2, borderColor: colors.border, borderWidth: 1 },
        kind === 'ghost' && { backgroundColor: 'transparent' },
        kind === 'danger' && { backgroundColor: 'rgba(248,113,113,0.12)' },
        { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}>
      {kind === 'primary' || kind === 'gold' ? (
        <LinearGradient
          colors={kind === 'gold' ? gradients.gold : gradients.brand}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.btnGradient}>
          {content}
        </LinearGradient>
      ) : (
        content
      )}
    </Pressable>
  );
}

// ---------- Inputs ----------
export function Input({ label, hint, style, ...props }: TextInputProps & { label?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <T variant="label">{label}</T> : null}
      <TextInput
        placeholderTextColor={colors.faint}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }, style]}
      />
      {hint ? <T variant="small" color={colors.faint}>{hint}</T> : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}>
      {icon ? <Icon name={icon} size={14} color={selected ? colors.accent : colors.muted} /> : null}
      <Text style={[styles.chipText, selected && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  multi,
}: {
  options: { id: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  multi?: boolean;
}) {
  return (
    <View style={styles.chipWrap}>
      {options.map((o) => {
        const sel = value.includes(o.id);
        return (
          <Chip
            key={o.id}
            label={o.label}
            selected={sel}
            onPress={() => {
              if (!multi) onChange([o.id]);
              else onChange(sel ? value.filter((v) => v !== o.id) : [...value, o.id]);
            }}
          />
        );
      })}
    </View>
  );
}

export function ToggleRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
  disabled,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.row, disabled && { opacity: 0.5 }]}>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <T>{title}</T>
        {subtitle ? <T variant="small">{subtitle}</T> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.surface3 }}
        thumbColor="#fff"
      />
    </View>
  );
}

export function LinkRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
  danger,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={18} color={danger ? colors.danger : colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <T color={danger ? colors.danger : undefined}>{title}</T>
        {subtitle ? <T variant="small">{subtitle}</T> : null}
      </View>
      {right ?? <Icon name="chevron-forward" size={18} color={colors.faint} />}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ gap: space.sm, marginTop: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T variant="label">{title}</T>
        {right}
      </View>
      {children}
    </View>
  );
}

// ---------- Badges / avatar ----------
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return <Icon name="checkmark-circle" size={size} color={colors.violet} />;
}
export function PremiumBadge({ size = 15 }: { size?: number }) {
  return <Icon name="diamond" size={size} color={colors.gold} />;
}

export function Pill({ label, color = colors.muted, bg = colors.surface2, icon }: { label: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Avatar({ path, size = 44, online }: { path?: string | null; size?: number; online?: boolean }) {
  const url = useSignedUrl(path);
  return (
    <View style={{ width: size, height: size }}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.avatarEmpty, { width: size, height: size, borderRadius: size / 2 }]}>
          <Icon name="person" size={size * 0.5} color={colors.faint} />
        </View>
      )}
      {online ? <View style={[styles.onlineDot, { width: size * 0.26, height: size * 0.26, borderRadius: size }]} /> : null}
    </View>
  );
}

// ---------- States ----------
export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} size="large" />
      {label ? <T variant="muted" style={{ marginTop: 12 }}>{label}</T> : null}
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={[styles.center, { paddingVertical: 48, gap: 10 }]}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={30} color={colors.accent} />
      </View>
      <T variant="h3" style={{ textAlign: 'center' }}>{title}</T>
      {body ? <T variant="muted" style={{ textAlign: 'center', maxWidth: 320 }}>{body}</T> : null}
      {action}
    </View>
  );
}

export function Banner({ icon, text, tone = 'info', action }: { icon: IconName; text: string; tone?: 'info' | 'warn' | 'gold'; action?: ReactNode }) {
  const c = tone === 'gold' ? colors.gold : tone === 'warn' ? colors.danger : colors.violet;
  const bg = tone === 'gold' ? colors.goldSoft : tone === 'warn' ? 'rgba(248,113,113,0.12)' : colors.violetSoft;
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={c} />
      <T variant="small" style={{ flex: 1, color: colors.text }}>{text}</T>
      {action}
    </View>
  );
}

const textStyles = StyleSheet.create({
  h1: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  h2: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  h3: { color: colors.text, fontSize: 17, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 21 },
});

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingBottom: space.xxl },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.sm, minHeight: 56 },
  headerSide: { minWidth: 44 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  btn: { borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.surface2 },
  btnGradient: { borderRadius: radius.pill },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 20 },
  btnText: { fontSize: 16, fontWeight: '700' },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 12,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  avatarEmpty: { backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  onlineDot: { position: 'absolute', right: 0, bottom: 0, backgroundColor: colors.success, borderWidth: 2, borderColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md },
});
