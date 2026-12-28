/**
 * Global floating mascot shown on every app page (except the mascot settings
 * page). Drag to move (position persisted locally); tap to play the next
 * uploaded sound + show the next reaction image; × turns the overlay off.
 */
import { usePathname } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';


import {
  DEFAULT_MASCOT_OVERLAY_PREFS,
  emptyMascotState,
  nextMascotIndex,
  type MascotAsset,
  type MascotOverlayPrefs,
  type MascotState,
} from '@/lib/mascot';
import { playMascotSound, pruneMascotPlayers } from '@/services/mascotAudio';
import { loadMascotOverlayPrefs, saveMascotOverlayPrefs } from '@/services/mascotOverlayPrefs';
import { loadMascotState } from '@/services/mascotStore';
import { useThemedStyles } from '@/store/ui';
import { shadowStyle } from '@/components/ui';
import type { ThemeColors } from '@/lib/theme';

const MASCOT_SIZE = 64;
const MARGIN = 10;
const REACTION_SIZE = 76;
const REACTION_TIMEOUT_MS = 2200;
const WEB_CONTOUR_SHADOW: ViewStyle | null =
  Platform.OS === 'web'
    ? ({ filter: 'drop-shadow(0 4px 8px rgba(22, 78, 74, 0.32))' } as unknown as ViewStyle)
    : null;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function FloatingMascot() {
  const pathname = usePathname();
  const styles = useThemedStyles(createStyles);

  const [mascot, setMascot] = useState<MascotState>(emptyMascotState);
  const [prefs, setPrefs] = useState<MascotOverlayPrefs>({ ...DEFAULT_MASCOT_OVERLAY_PREFS });
  const [pos, setPos] = useState({ x: DEFAULT_MASCOT_OVERLAY_PREFS.x, y: DEFAULT_MASCOT_OVERLAY_PREFS.y });
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [activeReaction, setActiveReaction] = useState<MascotAsset | null>(null);

  const loadedRef = useRef(false);
  const prevPathRef = useRef('');
  const mascotRef = useRef(mascot);
  const prefsRef = useRef(prefs);
  const posRef = useRef(pos);
  const layoutRef = useRef(layout);
  const soundIndexRef = useRef(-1);
  const reactionIndexRef = useRef(-1);
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef({ pageX: 0, pageY: 0, px: 0, py: 0, moved: false });

  useEffect(() => {
    mascotRef.current = mascot;
  }, [mascot]);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);
  useEffect(() => {
    posRef.current = pos;
  }, [pos]);
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    const onMascotPage = pathname === '/mascot' || pathname.startsWith('/mascot/');
    const wasMascotPage = prevPathRef.current === '/mascot' || prevPathRef.current.startsWith('/mascot/');
    prevPathRef.current = pathname;
    if (onMascotPage) return;
    if (loadedRef.current && !wasMascotPage) return;
    let cancelled = false;
    Promise.all([loadMascotState(), loadMascotOverlayPrefs()])
      .then(([state, nextPrefs]) => {
        if (cancelled) return;
        loadedRef.current = true;
        setMascot(state);
        setPrefs(nextPrefs);
        posRef.current = { x: nextPrefs.x, y: nextPrefs.y };
        setPos({ x: nextPrefs.x, y: nextPrefs.y });
        const ids = [...state.sounds.map((s) => s.id), ...state.reactions.map((r) => r.id)];
        pruneMascotPlayers(ids);
      })
      .catch(() => {
        if (!cancelled) loadedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(
    () => () => {
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    },
    [],
  );

  const handleTap = useCallback(() => {
    const state = mascotRef.current;
    const soundIndex = nextMascotIndex(state.sounds.length, soundIndexRef.current);
    if (soundIndex >= 0) {
      soundIndexRef.current = soundIndex;
      playMascotSound(state.sounds[soundIndex]);
    } else {
      soundIndexRef.current = -1;
    }
    const reactionIndex = nextMascotIndex(state.reactions.length, reactionIndexRef.current);
    if (reactionIndex >= 0) {
      reactionIndexRef.current = reactionIndex;
      setActiveReaction(state.reactions[reactionIndex]);
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = setTimeout(() => {
        reactionTimerRef.current = null;
        setActiveReaction(null);
      }, REACTION_TIMEOUT_MS);
    } else {
      reactionIndexRef.current = -1;
      setActiveReaction(null);
    }
  }, []);

  const persistPosition = useCallback(() => {
    const next: MascotOverlayPrefs = {
      ...prefsRef.current,
      enabled: true,
      x: posRef.current.x,
      y: posRef.current.y,
    };
    prefsRef.current = next;
    setPrefs(next);
    void saveMascotOverlayPrefs(next);
  }, []);

  const onResponderGrant = useCallback((event: GestureResponderEvent) => {
    dragRef.current = {
      pageX: event.nativeEvent.pageX,
      pageY: event.nativeEvent.pageY,
      px: posRef.current.x,
      py: posRef.current.y,
      moved: false,
    };
  }, []);

  const onResponderMove = useCallback((event: GestureResponderEvent) => {
    const drag = dragRef.current;
    const dx = event.nativeEvent.pageX - drag.pageX;
    const dy = event.nativeEvent.pageY - drag.pageY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    const { width, height } = layoutRef.current;
    const scaledSize = Math.round(MASCOT_SIZE * prefsRef.current.scale);
    const rangeX = Math.max(1, width - scaledSize - MARGIN * 2);
    const rangeY = Math.max(1, height - scaledSize - MARGIN * 2);
    const x = clamp01(drag.px + dx / rangeX);
    const y = clamp01(drag.py + dy / rangeY);
    posRef.current = { x, y };
    setPos({ x, y });
  }, []);

  const onResponderRelease = useCallback(() => {
    if (dragRef.current.moved) persistPosition();
    else handleTap();
  }, [handleTap, persistPosition]);

  const onResponderTerminate = useCallback(() => {
    if (dragRef.current.moved) persistPosition();
  }, [persistPosition]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== layoutRef.current.width || height !== layoutRef.current.height) {
      layoutRef.current = { width, height };
      setLayout({ width, height });
    }
  };

  const onMascotPage = pathname === '/mascot' || pathname.startsWith('/mascot/');
  const show =
    !onMascotPage &&
    prefs.enabled &&
    !!mascot.image &&
    layout.width > 0 &&
    layout.height > 0;
  const transparentImage = mascot.image?.transparent === true;

  const mascotSize = Math.round(MASCOT_SIZE * prefs.scale);
  const rangeX = Math.max(0, layout.width - mascotSize - MARGIN * 2);
  const rangeY = Math.max(0, layout.height - mascotSize - MARGIN * 2);
  const left = MARGIN + pos.x * rangeX;
  const top = MARGIN + pos.y * rangeY;
  const bubbleWidth = REACTION_SIZE + 8;
  const bubbleLeft = Math.min(
    Math.max(4, left + mascotSize / 2 - bubbleWidth / 2),
    Math.max(4, layout.width - bubbleWidth - 4),
  );
  let bubbleTop = top > REACTION_SIZE + 20 ? top - REACTION_SIZE - 8 : top + mascotSize + 6;
  bubbleTop = Math.min(Math.max(4, bubbleTop), Math.max(4, layout.height - REACTION_SIZE - 12));

  const reactionVisible =
    activeReaction && mascot.reactions.some((r) => r.id === activeReaction.id)
      ? activeReaction
      : null;

  return (
    <View
      pointerEvents="box-none"
      style={styles.overlayRoot}
      onLayout={handleLayout}
      testID="floating-mascot-layer"
    >
      {show ? (
        <>
          {reactionVisible ? (
            <View
              pointerEvents="none"
              style={[
                styles.reactionBubble,
                reactionVisible.transparent && styles.reactionBubbleTransparent,
                reactionVisible.transparent && WEB_CONTOUR_SHADOW,
                { left: bubbleLeft, top: bubbleTop },
              ]}
              testID="floating-mascot-reaction"
            >
              <View style={styles.reactionImageWrap} testID="floating-mascot-reaction-image">
                <Image
                  source={{ uri: reactionVisible.uri }}
                  style={styles.reactionImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          ) : null}
          <View
            style={[styles.mascotWrap, { left, top, width: mascotSize, height: mascotSize }]}
            pointerEvents="box-none"
          >
            <View
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={onResponderGrant}
              onResponderMove={onResponderMove}
              onResponderRelease={onResponderRelease}
              onResponderTerminate={onResponderTerminate}
              style={[
                styles.mascotTouch,
                { width: mascotSize, height: mascotSize },
                transparentImage
                  ? styles.mascotTouchTransparent
                  : [styles.mascotCard, { borderRadius: mascotSize / 2 }],
                transparentImage && WEB_CONTOUR_SHADOW,
              ]}
              testID="floating-mascot"
              accessibilityRole="button"
              accessibilityLabel="懸浮吉祥物，可拖曳移動或點一下"
            >
              <View
                style={
                  transparentImage
                    ? { width: mascotSize, height: mascotSize }
                    : { width: Math.max(18, mascotSize - 8), height: Math.max(18, mascotSize - 8) }
                }
                testID="floating-mascot-image"
              >
                <Image
                  source={{ uri: mascot.image!.uri }}
                  style={styles.mascotImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 50,
  },
  mascotWrap: {
    position: 'absolute',
  },
  mascotTouch: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotCard: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.brandSoft,
    overflow: 'hidden',
    ...shadowStyle('0 8px 20px rgba(22, 78, 74, 0.22)', '#164E4A', 0.22, 10, 6, 6),
  },
  mascotTouchTransparent: {
    backgroundColor: 'transparent',
    overflow: 'visible',
  },
  mascotImage: { width: '100%', height: '100%' },
  reactionBubble: {
    position: 'absolute',
    width: REACTION_SIZE + 8,
    height: REACTION_SIZE + 8,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowStyle('0 8px 20px rgba(22, 78, 74, 0.18)', '#164E4A', 0.18, 10, 6, 5),
  },
  reactionBubbleTransparent: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: 'none' } as object)
      : { elevation: 0, shadowOpacity: 0 }),
  },
  reactionImageWrap: { width: REACTION_SIZE, height: REACTION_SIZE },
  reactionImage: { width: '100%', height: '100%' },
});
