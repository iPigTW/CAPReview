/**
 * Device-local UI preferences: colour mode (light / dark) and answer sound
 * effects. Stored separately from learning progress so "重設學習資料" does not
 * reset the user's appearance or sound choices.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, Platform } from 'react-native';

import { initAnswerSounds } from '@/lib/sounds';
import { darkColors, lightColors, type ThemeColors, type ThemeMode } from '@/lib/theme';

export const UI_STORAGE_KEY = 'capreview.ui.v1';

export type UIPrefs = { theme: ThemeMode; sound: boolean };

type UIContextValue = {
  ready: boolean;
  mode: ThemeMode;
  dark: boolean;
  colors: ThemeColors;
  sound: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setSound: (on: boolean) => void;
  toggleSound: () => void;
};

const DEFAULT_PREFS: UIPrefs = { theme: 'light', sound: true };

const UIContext = createContext<UIContextValue | null>(null);

function normalizePrefs(raw: unknown): UIPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  const obj = raw as { theme?: unknown; sound?: unknown };
  return {
    theme: obj.theme === 'dark' ? 'dark' : 'light',
    sound: obj.sound !== false,
  };
}

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UIPrefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);

  // Warm up the answer sound players once at app startup so the first quiz
  // questions have audio ready (instead of loading on the first tap).
  useEffect(() => {
    initAnswerSounds();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded = DEFAULT_PREFS;
      try {
        const raw = await AsyncStorage.getItem(UI_STORAGE_KEY);
        if (raw) loaded = normalizePrefs(JSON.parse(raw));
      } catch {
        loaded = DEFAULT_PREFS;
      }
      if (cancelled) return;
      setPrefs(loaded);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep native system controls (keyboard, scrollbars, share sheets…) in sync.
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    try {
      Appearance.setColorScheme(prefs.theme);
    } catch {
      // Optional API on older native runtimes.
    }
  }, [prefs.theme, ready]);

  const save = useCallback((next: UIPrefs) => {
    AsyncStorage.setItem(UI_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const setMode = useCallback(
    (mode: ThemeMode) => {
      setPrefs((prev) => {
        if (prev.theme === mode) return prev;
        const next = { ...prev, theme: mode };
        save(next);
        return next;
      });
    },
    [save],
  );
  const toggleMode = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...prev, theme: prev.theme === 'dark' ? ('light' as const) : ('dark' as const) };
      save(next);
      return next;
    });
  }, [save]);
  const setSound = useCallback(
    (on: boolean) => {
      setPrefs((prev) => {
        if (prev.sound === on) return prev;
        const next = { ...prev, sound: on };
        save(next);
        return next;
      });
    },
    [save],
  );
  const toggleSound = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...prev, sound: !prev.sound };
      save(next);
      return next;
    });
  }, [save]);

  const value = useMemo<UIContextValue>(
    () => ({
      ready,
      mode: prefs.theme,
      dark: prefs.theme === 'dark',
      colors: prefs.theme === 'dark' ? darkColors : lightColors,
      sound: prefs.sound,
      setMode,
      toggleMode,
      setSound,
      toggleSound,
    }),
    [ready, prefs.theme, prefs.sound, setMode, toggleMode, setSound, toggleSound],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI(): UIContextValue {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used inside UIProvider');
  return ctx;
}

/** Theme values for a screen/component: `const { colors, dark } = useTheme()`. */
export function useTheme(): UIContextValue {
  return useUI();
}

const styleCache = new WeakMap<ThemeColors, Map<object, unknown>>();

/**
 * Build (and cache per palette) a StyleSheet from a module-level factory:
 *   const createStyles = (colors: ThemeColors) => StyleSheet.create({ ... });
 *   const styles = useThemedStyles(createStyles);
 */
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useUI();
  return useMemo(() => {
    let perPalette = styleCache.get(colors);
    if (!perPalette) {
      perPalette = new Map();
      styleCache.set(colors, perPalette);
    }
    if (!perPalette.has(factory)) perPalette.set(factory, factory(colors));
    return perPalette.get(factory) as T;
  }, [colors, factory]);
}
