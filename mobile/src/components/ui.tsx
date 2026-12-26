/**
 * Shared visual primitives for the CAPReview Expo app.
 * Warm paper background, white cards, deep teal + citrus orange accents.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function shadowStyle(
  web: string,
  color: string,
  opacity: number,
  radius: number,
  offsetY: number,
  elevation: number,
): ViewStyle {
  return (
    Platform.select<ViewStyle>({
      web: { boxShadow: web } as ViewStyle,
      android: { elevation },
      default: {
        shadowColor: color,
        shadowOpacity: opacity,
        shadowRadius: radius,
        shadowOffset: { width: 0, height: offsetY },
      },
    }) || {}
  );
}

export const cardShadow = shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2);

/* ------------------------------------------------------------------ */
/* Icon                                                               */
/* ------------------------------------------------------------------ */
export function Icon({
  name,
  size = 22,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.ink} style={style} />;
}

/* ------------------------------------------------------------------ */
/* Card                                                               */
/* ------------------------------------------------------------------ */
export function Card({
  children,
  style,
  testID,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View testID={testID} style={[styles.card, style]}>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons & icon buttons                                             */
/* ------------------------------------------------------------------ */
export type BtnVariant = 'brand' | 'accent' | 'ghost' | 'soft' | 'dangerSoft';
export type BtnSize = 'sm' | 'md' | 'lg';

const btnColors = (colors: ThemeColors): {
  bg: Record<BtnVariant, string>;
  fg: Record<BtnVariant, string>;
} => ({
  bg: {
    brand: colors.brand,
    accent: colors.accent,
    ghost: 'transparent',
    soft: colors.brandSoft,
    dangerSoft: colors.badSoft,
  },
  fg: {
    brand: colors.white,
    accent: colors.white,
    ghost: colors.brand2,
    soft: colors.brand2,
    dangerSoft: colors.bad,
  },
});

export function AppButton({
  variant = 'brand',
  size = 'md',
  block = false,
  icon,
  trailingIcon,
  disabled = false,
  loading = false,
  onPress,
  children,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}: {
  variant?: BtnVariant;
  size?: BtnSize;
  block?: boolean;
  icon?: IconName;
  trailingIcon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  onPress?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { bg: btnBg, fg: btnFg } = btnColors(colors);
  const fontSize = size === 'lg' ? 16 : size === 'sm' ? 13 : 15;
  const iconSize = size === 'sm' ? 15 : 18;
  const fg = btnFg[variant];
  const isDisabled = disabled || loading;
  const shadow =
    isDisabled || variant === 'ghost' || variant === 'soft' || variant === 'dangerSoft'
      ? undefined
      : variant === 'accent'
        ? shadowStyle('0 6px 16px rgba(242, 107, 58, 0.28)', '#F26B3A', 0.28, 8, 6, 3)
        : shadowStyle('0 6px 16px rgba(22, 78, 74, 0.22)', '#164E4A', 0.22, 8, 6, 3);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        size === 'sm' ? styles.btnSm : size === 'lg' ? styles.btnLg : styles.btnMd,
        { backgroundColor: btnBg[variant] },
        variant === 'ghost' && styles.btnGhost,
        block && styles.btnBlock,
        shadow,
        isDisabled && styles.btnDisabled,
        pressed && !isDisabled && { transform: [{ scale: 0.97 }], opacity: 0.92 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <Icon name={icon} size={iconSize} color={fg} />
      ) : null}
      <Text style={[styles.btnText, { fontSize, color: fg }, textStyle]}>{children}</Text>
      {trailingIcon ? <Icon name={trailingIcon} size={iconSize} color={fg} /> : null}
    </Pressable>
  );
}

export function IconButton({
  name,
  size = 22,
  color,
  on,
  onPress,
  accessibilityLabel,
  style,
  buttonSize = 40,
  testID,
}: {
  name: IconName;
  size?: number;
  color?: string;
  on?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  buttonSize?: number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: buttonSize, height: buttonSize, borderRadius: buttonSize / 2 },
        pressed && styles.iconBtnPressed,
        style,
      ]}
    >
      <Icon name={name} size={size} color={on ? colors.accent : (color ?? colors.ink)} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Chips                                                              */
/* ------------------------------------------------------------------ */
export function Chip({
  label,
  active = false,
  disabled = false,
  count,
  onPress,
  style,
  testID,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  count?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        active && shadowStyle('0 4px 12px rgba(22, 78, 74, 0.22)', '#164E4A', 0.22, 6, 4, 2),
        disabled && { opacity: 0.4 },
        pressed && !disabled && { transform: [{ scale: 0.96 }] },
        style,
      ]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      {count ? (
        <Text style={[styles.chipCount, active && styles.chipTextActive]}>{count}</Text>
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Tags                                                               */
/* ------------------------------------------------------------------ */
export type TagVariant = 'ok' | 'bad' | 'soft' | 'gold' | 'gray' | 'accent';

const tagColors = (colors: ThemeColors): {
  bg: Record<TagVariant, string>;
  fg: Record<TagVariant, string>;
} => ({
  bg: {
    ok: colors.okSoft,
    bad: colors.badSoft,
    soft: colors.brandSoft,
    gold: colors.goldSoft,
    gray: colors.surfaceMuted,
    accent: colors.accentSoft,
  },
  fg: {
    ok: colors.ok,
    bad: colors.bad,
    soft: colors.brand2,
    gold: colors.goldInk,
    gray: colors.muted,
    accent: colors.accentDeep,
  },
});

export function Tag({
  label,
  variant = 'gray',
  bg,
  color,
  style,
}: {
  label: string;
  variant?: TagVariant;
  bg?: string;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const tagPalette = tagColors(colors);
  return (
    <View style={[styles.tag, { backgroundColor: bg ?? tagPalette.bg[variant] }, style]}>
      <Text style={[styles.tagText, { color: color ?? tagPalette.fg[variant] }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Subject tile                                                       */
/* ------------------------------------------------------------------ */
export type TileSize = 'sm' | 'md' | 'lg';

export function STile({
  subject,
  size = 'md',
  onTint = false,
}: {
  subject: { icon: string; color: string; tint: string };
  size?: TileSize;
  onTint?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const dim = size === 'lg' ? 56 : size === 'sm' ? 34 : 44;
  const radius = size === 'lg' ? 17 : size === 'sm' ? 10 : 13;
  const isTwo = Array.from(subject.icon || '').length > 1;
  const fontSize = isTwo ? (size === 'lg' ? 16 : size === 'sm' ? 11 : 13) : size === 'lg' ? 23 : size === 'sm' ? 14 : 18;
  return (
    <View
      style={[
        styles.stile,
        {
          width: dim,
          height: dim,
          borderRadius: radius,
          backgroundColor: onTint ? colors.card : subject.tint,
          borderWidth: onTint ? 1 : 0,
          borderColor: subject.tint,
        },
        onTint && shadowStyle('0 6px 16px rgba(22, 78, 74, 0.08)', '#164E4A', 0.08, 8, 6, 2),
      ]}
    >
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: fonts.serif,
          fontWeight: '800',
          fontSize,
          color: subject.color,
          letterSpacing: isTwo ? 0 : -0.3,
          lineHeight: fontSize * 1.25,
        }}
      >
        {subject.icon}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Progress                                                           */
/* ------------------------------------------------------------------ */
export function ProgressBar({
  pct,
  color,
  height = 7,
  style,
}: {
  pct: number;
  color?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <View style={[{ height, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${clamped}%`, height: '100%', borderRadius: 999, backgroundColor: color ?? colors.brand }} />
    </View>
  );
}

export function ProgressRing({
  size,
  stroke,
  pct,
  color,
  trackColor,
  innerBg,
  innerInset,
  children,
}: {
  size: number;
  stroke: number;
  pct: number;
  color: string;
  trackColor: string;
  innerBg: string;
  innerInset: number;
  children?: React.ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const center = size / 2;
  return (
    <View style={{ width: size, height: size, flexShrink: 0 }}>
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        {clamped > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - clamped / 100)}
            transform={`rotate(-90 ${center} ${center})`}
          />
        ) : null}
      </Svg>
      <View
        style={{
          position: 'absolute',
          top: innerInset,
          left: innerInset,
          right: innerInset,
          bottom: innerInset,
          borderRadius: size / 2,
          backgroundColor: innerBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Headings                                                           */
/* ------------------------------------------------------------------ */
export function PageHead({
  title,
  subtitle,
  style,
}: {
  title: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[{ paddingHorizontal: 18, paddingTop: 8 }, style]}>
      <Text style={styles.pageH1}>{title}</Text>
      {subtitle ? <Text style={styles.pageP}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionHead({
  title,
  right,
  rightOnPress,
  style,
}: {
  title: string;
  right?: string;
  rightOnPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.secHead, style]}>
      <Text style={styles.secH2}>{title}</Text>
      {right ? (
        rightOnPress ? (
          <Pressable onPress={rightOnPress} hitSlop={8} accessibilityRole="button">
            <Text style={styles.secMore}>{right}</Text>
          </Pressable>
        ) : (
          <Text style={styles.secMuted}>{right}</Text>
        )
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state                                                        */
/* ------------------------------------------------------------------ */
export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: IconName;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIc}>
        <Icon name={icon} size={32} color={colors.brand} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyP}>{description}</Text> : null}
      {children ? <View style={styles.emptyActions}>{children}</View> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Keyword chip (chapter page)                                        */
/* ------------------------------------------------------------------ */
export function Keyword({ label, bg, color }: { label: string; bg?: string; color?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View
      style={[
        styles.kw,
        bg ? { backgroundColor: bg, borderColor: 'transparent' } : null,
      ]}
    >
      <Text style={[styles.kwText, color ? { color } : null]}>{label}</Text>
    </View>
  );
}

export const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    ...cardShadow,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 0,
  },
  btnMd: { paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14 },
  btnSm: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 11 },
  btnLg: { paddingVertical: 15, paddingHorizontal: 22, borderRadius: 16 },
  btnGhost: { borderWidth: 1.5, borderColor: colors.line },
  btnBlock: { width: '100%' },
  btnDisabled: { opacity: 0.45 },
  btnText: { fontWeight: '700', letterSpacing: 0.3, textAlign: 'center' },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  iconBtnPressed: { backgroundColor: 'rgba(22, 78, 74, 0.07)' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 13.5, fontWeight: '600', color: colors.ink2 },
  chipTextActive: { color: colors.white },
  chipCount: { fontSize: 11.5, fontWeight: '500', color: colors.ink2, opacity: 0.65 },
  tag: { paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, alignSelf: 'flex-start' },
  tagText: { fontSize: 11.5, fontWeight: '700', lineHeight: 18 },
  stile: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  pageH1: {
    fontFamily: fonts.serif,
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: 0.5,
    lineHeight: 35,
    color: colors.ink,
  },
  pageP: { marginTop: 6, fontSize: 13.5, color: colors.muted, lineHeight: 21 },
  secHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  secH2: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.ink,
  },
  secMore: { fontSize: 13, fontWeight: '600', color: colors.brand2 },
  secMuted: { fontSize: 12.5, color: colors.muted },
  empty: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 },
  emptyIc: {
    width: 68,
    height: 68,
    borderRadius: 22,
    marginBottom: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyP: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 260,
    marginBottom: 16,
  },
  emptyActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  kw: {
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  kwText: { fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
});
