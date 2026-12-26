/**
 * Small celebratory animation shown when a practice answer is correct:
 * the explanation card pops in, the correct option bounces, and a burst of
 * confetti-like sparkles flies out around the verdict. Uses RN Animated only
 * (works on Android, iOS and web without extra dependencies).
 */
import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/store/ui';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function useAnimatedValue(initial: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initial));
  return value;
}

const PARTICLES = [
  { dx: -98, dy: -24, size: 8, round: true },
  { dx: 96, dy: -28, size: 9, round: false },
  { dx: -74, dy: -42, size: 7, round: false },
  { dx: 76, dy: 30, size: 7, round: true },
  { dx: -60, dy: 36, size: 9, round: false },
  { dx: 64, dy: -42, size: 8, round: true },
  { dx: -26, dy: -46, size: 6, round: true },
  { dx: 32, dy: 42, size: 8, round: false },
  { dx: -112, dy: 8, size: 6, round: false },
  { dx: 114, dy: -6, size: 6, round: true },
  { dx: -44, dy: 14, size: 5, round: true },
  { dx: 50, dy: 14, size: 5, round: false },
];

/** Flying sparkles/dots rendered inside the explanation card. */
export function CorrectBurst({ active, burstKey }: { active: boolean; burstKey: string }) {
  const { colors, dark } = useTheme();
  const progress = useAnimatedValue(0);

  useEffect(() => {
    if (!active) {
      progress.stopAnimation();
      progress.setValue(0);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start();
    return () => anim.stop();
  }, [active, burstKey, progress]);

  const palette = [
    colors.gold,
    colors.accent,
    colors.ok,
    colors.brand3,
    dark ? '#FFE08A' : '#E6A23C',
  ];

  return (
    <View pointerEvents="none" style={styles.burstLayer} testID="correct-burst">
      {PARTICLES.map((p, i) => {
        const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] });
        const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] });
        const scale = progress.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0.2, 1.15, 0.65] });
        const opacity = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 0] });
        const rotate = progress.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', `${p.round ? 160 : 220}deg`],
        });
        return (
          <Animated.View
            key={i}
            testID="correct-particle"
            style={[
              styles.particle,
              {
                width: p.size,
                height: p.size,
                borderRadius: p.round ? p.size / 2 : 2,
                backgroundColor: palette[i % palette.length],
                opacity,
                transform: [{ translateX }, { translateY }, { scale }, { rotate }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

/** Springy reveal for the explanation card; idle (no animation) for wrong answers. */
export function CorrectReveal({
  active,
  burstKey,
  style,
  children,
}: {
  active: boolean;
  burstKey: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const scale = useAnimatedValue(1);
  const opacity = useAnimatedValue(1);
  const translateY = useAnimatedValue(0);

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    scale.setValue(0.9);
    opacity.setValue(0);
    translateY.setValue(8);
    const anim = Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 180, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(translateY, { toValue: 0, friction: 6, tension: 170, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [active, burstKey, scale, opacity, translateY]);

  return (
    <Animated.View
      testID={active ? 'correct-effect' : undefined}
      style={[style, { opacity, transform: [{ translateY }, { scale }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** Wraps an option row and gives it a quick bounce when it becomes the correct answer. */
export function BounceView({
  active,
  style,
  children,
}: {
  active: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const scale = useAnimatedValue(1);

  useEffect(() => {
    if (!active) {
      scale.stopAnimation();
      scale.setValue(1);
      return;
    }
    scale.setValue(0.955);
    const anim = Animated.sequence([
      Animated.spring(scale, { toValue: 1.035, friction: 4, tension: 220, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 180, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [active, scale]);

  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  burstLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -26,
    height: 96,
    zIndex: 3,
  },
  particle: {
    position: 'absolute',
    left: 42,
    top: 47,
  },
});
