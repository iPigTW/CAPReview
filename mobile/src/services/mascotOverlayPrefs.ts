/** Device-local floating mascot visibility + persisted drag position. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_MASCOT_OVERLAY_PREFS,
  MASCOT_OVERLAY_KEY,
  normalizeMascotOverlayPrefs,
  type MascotOverlayPrefs,
} from '@/lib/mascot';

export async function loadMascotOverlayPrefs(): Promise<MascotOverlayPrefs> {
  try {
    const raw = await AsyncStorage.getItem(MASCOT_OVERLAY_KEY);
    if (!raw) return { ...DEFAULT_MASCOT_OVERLAY_PREFS };
    return normalizeMascotOverlayPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MASCOT_OVERLAY_PREFS };
  }
}

export async function saveMascotOverlayPrefs(prefs: MascotOverlayPrefs): Promise<MascotOverlayPrefs> {
  const normalized = normalizeMascotOverlayPrefs(prefs);
  try {
    await AsyncStorage.setItem(MASCOT_OVERLAY_KEY, JSON.stringify(normalized));
  } catch {
    // Keep the in-memory preference even if persistence fails.
  }
  return normalized;
}
