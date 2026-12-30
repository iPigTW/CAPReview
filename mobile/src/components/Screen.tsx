/**
 * Page shell: fixed top bar + scrolling content, plus the single persistent
 * bottom tab bar mounted once in `_layout.tsx` so it never slides, flickers
 * or remounts during screen transitions.
 */
import { useNavigationContainerRef, usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconButton, shadowStyle } from '@/components/ui';
import { useTheme, useThemedStyles } from '@/store/ui';
import { type ThemeColors } from '@/lib/theme';

export const TAB_ROUTES = [
  { path: '/home', routeName: 'home', label: '首頁', icon: 'home-outline' as const, iconActive: 'home' as const },
  {
    path: '/subjects',
    routeName: 'subjects',
    label: '複習',
    icon: 'book-outline' as const,
    iconActive: 'book' as const,
  },
  {
    path: '/quiz',
    routeName: 'quiz/index',
    label: '測驗',
    icon: 'clipboard-outline' as const,
    iconActive: 'clipboard' as const,
  },
  {
    path: '/exams',
    routeName: 'exams/index',
    label: '歷屆',
    icon: 'library-outline' as const,
    iconActive: 'library' as const,
  },
  { path: '/me', routeName: 'me', label: '我的', icon: 'person-outline' as const, iconActive: 'person' as const },
];

const TAB_PATH_SET = new Set(TAB_ROUTES.map((t) => t.path));
const PILL_WIDTH = 48;
const PILL_HEIGHT = 28;
const BAR_PAD_X = 10;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function tabFor(path: string): string {
  const root = String(path || '').split('/').filter(Boolean)[0] || 'home';
  if (root === 'home' || root === 'plan') return '/home';
  if (root === 'custom-curriculum') return '/subjects';
  if (root === 'quiz' || root === 'result' || root === 'mybank' || root === 'shared') return '/quiz';
  if (root === 'exams') return '/exams';
  if (root === 'me' || root === 'friends' || root === 'wrongbook' || root === 'bookmarks' || root === 'notes' || root === 'mascot' || root === 'about' || root === 'sync' || root === 'admin' || root === 'ai-settings') {
    return '/me';
  }
  return '/subjects';
}

function tabIndexFor(path: string): number {
  const active = tabFor(path);
  const idx = TAB_ROUTES.findIndex((t) => t.path === active);
  return idx >= 0 ? idx : 0;
}

/**
 * Switch to a tab root. On native, resets the root stack to the target tab with
 * a single transition (instead of `dismissAll()` + `replace()` playing two
 * competing animations). React Navigation 7 requires a complete state for
 * RESET, so we reuse the live root state's key/routeNames/routeKeySeq.
 */
export function useSwitchTab() {
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useNavigationContainerRef();

  return (path: string) => {
    const active = tabFor(pathname);
    if (path === active && pathname === path) return;

    const target = TAB_ROUTES.find((t) => t.path === path);
    const isAtTabRoot = TAB_PATH_SET.has(pathname);

    if (Platform.OS !== 'web' && !isAtTabRoot && target && navRef.isReady()) {
      const root = navRef.getRootState() as unknown as
        | {
            key?: string;
            type?: unknown;
            routeNames?: string[];
            routeKeySeq?: number;
          }
        | undefined;
      if (root && Array.isArray(root.routeNames) && root.routeNames.includes(target.routeName)) {
        try {
          navRef.dispatch({
            type: 'RESET',
            payload: {
              key: root.key,
              type: root.type,
              index: 0,
              routeNames: root.routeNames,
              routeKeySeq: root.routeKeySeq,
              stale: false,
              routes: [{ key: `${target.routeName}-${Date.now()}`, name: target.routeName }],
            },
          } as never);
          return;
        } catch {
          // Fall back to the imperative router below.
        }
      }
    }

    if (isAtTabRoot) {
      router.replace(path as never);
      return;
    }
    if (router.canDismiss()) router.dismissAll();
    if (pathname !== path) router.replace(path as never);
    else if (router.canDismiss()) router.dismissAll();
  };
}

/** Single persistent tab bar mounted in `_layout.tsx` with a gliding active pill. */
export function PersistentTabBar() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const switchTab = useSwitchTab();

  const hidden = pathname === '/quiz/run' || pathname === '/admin';
  const active = tabFor(pathname);
  const activeIdx = tabIndexFor(pathname);

  const [barWidth, setBarWidth] = useState(0);
  const tabWidth = barWidth > BAR_PAD_X * 2 ? (barWidth - BAR_PAD_X * 2) / TAB_ROUTES.length : 0;
  const targetPillX = tabWidth ? tabWidth * activeIdx + (tabWidth - PILL_WIDTH) / 2 : 0;

  const pillX = useRef(new Animated.Value(0)).current;
  const pillInitialized = useRef(false);
  const iconScales = useRef(TAB_ROUTES.map((_, i) => new Animated.Value(i === activeIdx ? 1 : 1))).current;
  const prevIdxRef = useRef(activeIdx);

  useEffect(() => {
    if (!tabWidth) return;
    if (!pillInitialized.current) {
      pillX.setValue(targetPillX);
      pillInitialized.current = true;
      return;
    }
    Animated.spring(pillX, {
      toValue: targetPillX,
      damping: 22,
      stiffness: 260,
      mass: 0.78,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [pillX, tabWidth, targetPillX]);

  useEffect(() => {
    if (prevIdxRef.current === activeIdx) return;
    prevIdxRef.current = activeIdx;
    const scale = iconScales[activeIdx];
    if (!scale) return;
    scale.stopAnimation();
    scale.setValue(0.86);
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 260,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIdx, iconScales]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - barWidth) > 0.5) setBarWidth(w);
  };

  if (hidden) return null;

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.tabbar,
        { paddingBottom: 7 + insets.bottom },
        shadowStyle('0 -8px 24px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 12, -8, 8),
      ]}
    >
      {/* Shared sliding active capsule */}
      {tabWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingPill,
            {
              transform: [{ translateX: pillX }],
            },
          ]}
        />
      ) : null}

      {TAB_ROUTES.map((t, i) => {
        const on = pathname === t.path || active === t.path;
        return (
          <Pressable
            key={t.path}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            testID={`tab-${t.path.slice(1)}`}
            onPress={() => switchTab(t.path)}
            style={({ pressed }) => [styles.tabItem, pressed && { opacity: 0.72 }]}
          >
            <Animated.View style={[styles.tabIc, { transform: [{ scale: iconScales[i] }] }]}>
              <Icon name={on ? t.iconActive : t.icon} size={21} color={on ? colors.brand : colors.tabInactive} />
            </Animated.View>
            <Text style={[styles.tabLabel, on && { color: colors.brand }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Screen({
  title,
  back = true,
  onBack,
  right,
  children,
  contentStyle,
  scrollRef,
}: {
  /** When omitted the page draws its own large heading (page-head / about-hero / home). */
  title?: string;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  /** Kept for compatibility; visibility is controlled by PersistentTabBar in `_layout.tsx`. */
  tabbar?: boolean;
  children?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.RefObject<ScrollViewInstance | null>;
}) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const webAnim = useRef(new Animated.Value(Platform.OS === 'web' ? 0 : 1)).current;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    webAnim.setValue(0);
    Animated.timing(webAnim, {
      toValue: 1,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [webAnim]);

  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  const scrollView = (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={[{ paddingTop: title === undefined ? insets.top : 0, paddingBottom: 28 }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );

  return (
    <View style={styles.root}>
      {title !== undefined ? (
        <View style={[styles.topbar, { paddingTop: insets.top, height: 56 + insets.top }]}>
          {back ? (
            <IconButton name="chevron-back" accessibilityLabel="返回" onPress={goBack} testID="topbar-back" />
          ) : (
            <View style={{ width: 40 }} />
          )}
          <Text style={styles.topTitle} numberOfLines={1}>
            {title}
          </Text>
          {right ?? <View style={{ width: 40 }} />}
        </View>
      ) : null}
      {Platform.OS === 'web' ? (
        <Animated.View
          style={{
            flex: 1,
            opacity: webAnim,
            transform: [
              {
                translateY: webAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          }}
        >
          {scrollView}
        </Animated.View>
      ) : (
        scrollView
      )}
    </View>
  );
}

export function useTopBack() {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.bg,
    zIndex: 30,
  },
  topTitle: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '700', color: colors.ink },
  scroll: { flex: 1 },
  tabbar: {
    flexDirection: 'row',
    paddingTop: 7,
    paddingHorizontal: BAR_PAD_X,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: 'rgba(22, 78, 74, 0.08)',
  },
  slidingPill: {
    position: 'absolute',
    left: BAR_PAD_X,
    top: 12,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 2, paddingTop: 5, paddingBottom: 2 },
  tabIc: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2, color: colors.tabInactive },
});
