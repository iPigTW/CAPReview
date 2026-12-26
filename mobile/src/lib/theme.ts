import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark';

/**
 * Warm paper + deep teal + citrus orange (light) and a deep ink-teal night
 * palette (dark). Every screen reads these through `useUI()/useTheme()` so
 * switching modes re-renders in place without restarting the app.
 */
export type ThemeColors = {
  bg: string;
  bgDeep: string;
  card: string;
  cardAlt: string;
  cardWarm: string;
  ink: string;
  ink2: string;
  muted: string;
  line: string;
  lineSoft: string;
  brand: string;
  brand2: string;
  brand3: string;
  brandSoft: string;
  accent: string;
  accentDeep: string;
  accentSoft: string;
  gold: string;
  goldSoft: string;
  goldInk: string;
  ok: string;
  okSoft: string;
  bad: string;
  badSoft: string;
  tabInactive: string;
  placeholder: string;
  chevron: string;
  white: string;
  surfaceMuted: string;
  segmentBg: string;
  track: string;
  outerBg: string;
  tabBar: string;
};

export const lightColors: ThemeColors = {
  bg: '#F7F4EE',
  bgDeep: '#EFE9DD',
  card: '#FFFFFF',
  cardAlt: '#FAF7F1',
  cardWarm: '#FFFDF7',
  ink: '#1D2A28',
  ink2: '#44534F',
  muted: '#7B8784',
  line: '#E8E1D4',
  lineSoft: '#F0EBE1',
  brand: '#164E4A',
  brand2: '#1F6A63',
  brand3: '#2E8A7E',
  brandSoft: '#E2EFEC',
  accent: '#F26B3A',
  accentDeep: '#D9552A',
  accentSoft: '#FDECE5',
  gold: '#F2C14E',
  goldSoft: '#FBF1D6',
  goldInk: '#8A5E0B',
  ok: '#2C8A59',
  okSoft: '#E2F3E9',
  bad: '#D5483B',
  badSoft: '#FBE6E3',
  tabInactive: '#8D9794',
  placeholder: '#A9B0AD',
  chevron: '#B4BCB9',
  white: '#FFFFFF',
  surfaceMuted: '#F4F1EA',
  segmentBg: '#ECE6DA',
  track: '#EDE7DB',
  outerBg: '#E7E1D4',
  tabBar: '#FFFFFF',
};

export const darkColors: ThemeColors = {
  bg: '#0E1918',
  bgDeep: '#0A1312',
  card: '#162523',
  cardAlt: '#1B2D2B',
  cardWarm: '#192A28',
  ink: '#ECF3F0',
  ink2: '#C8D6D2',
  muted: '#91A49F',
  line: '#2B3F3C',
  lineSoft: '#213431',
  brand: '#339688',
  brand2: '#63B9AD',
  brand3: '#7FCFC3',
  brandSoft: '#1A3432',
  accent: '#F26B3A',
  accentDeep: '#FF8A5C',
  accentSoft: '#3A241C',
  gold: '#F2C14E',
  goldSoft: '#372F1B',
  goldInk: '#F2C14E',
  ok: '#42B07D',
  okSoft: '#163325',
  bad: '#E26A5F',
  badSoft: '#3A1F1D',
  tabInactive: '#7D8F8B',
  placeholder: '#70837F',
  chevron: '#5E716D',
  white: '#FFFFFF',
  surfaceMuted: '#1E312F',
  segmentBg: '#203330',
  track: '#2A3D3A',
  outerBg: '#070D0D',
  tabBar: '#13201F',
};

/** Backwards-compatible light palette (unused after all screens adopt useTheme). */
export const colors = lightColors;

export const fonts = {
  serif:
    Platform.select({
      ios: 'Songti TC',
      android: 'serif',
      web: '"Noto Serif TC", "Songti TC", "PMingLiU", "Source Han Serif TC", Georgia, "Times New Roman", serif',
      default: 'serif',
    }) || 'serif',
  sans:
    Platform.select({
      ios: 'PingFang TC',
      android: 'sans-serif',
      web: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", system-ui, -apple-system, "Segoe UI", sans-serif',
      default: 'sans-serif',
    }) || 'sans-serif',
  mono:
    Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      default: 'monospace',
    }) || 'monospace',
};

/** Soft teal-tinted shadow used on cards (iOS/web shadow props + Android elevation). */
export const cardShadow: ViewStyle = Platform.select<ViewStyle>({
  web: { boxShadow: '0 6px 22px rgba(22, 78, 74, 0.06)' } as ViewStyle,
  android: { elevation: 2 },
  default: {
    shadowColor: '#164E4A',
    shadowOpacity: 0.06,
    shadowRadius: 11,
    shadowOffset: { width: 0, height: 6 },
  },
});

/** Serif heading text style helper. */
export const serif = (size: number, weight: TextStyle['fontWeight'] = '900'): TextStyle => ({
  fontFamily: fonts.serif,
  fontSize: size,
  fontWeight: weight,
});

export const RING_TRACK = '#EDE7DB';
