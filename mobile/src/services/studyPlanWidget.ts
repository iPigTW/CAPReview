/**
 * Bridge between the JS study plan and the Android home-screen widget.
 *
 * Every sync writes a self-contained snapshot (today + all upcoming planned
 * days + exam date + today's progress) into native SharedPreferences, then
 * asks the AppWidgetProvider to redraw all placed widgets. The widget can
 * therefore roll over to a new day without the app being launched.
 */
import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { buildStudyWidgetSnapshot, type AppState } from '@/lib/core';

type NativeStudyPlanWidget = {
  syncSnapshot: (json: string) => boolean;
  refresh: () => boolean;
};

let cached: NativeStudyPlanWidget | null | undefined;

function nativeModule(): NativeStudyPlanWidget | null {
  if (Platform.OS !== 'android') return null;
  if (cached === undefined) {
    try {
      cached = requireNativeModule<NativeStudyPlanWidget>('StudyPlanWidget');
    } catch {
      cached = null;
    }
  }
  return cached;
}

/** Push the latest plan/progress snapshot to the home-screen widget. */
export function syncStudyPlanWidget(state: AppState, now: Date = new Date()): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    return mod.syncSnapshot(JSON.stringify(buildStudyWidgetSnapshot(state, now))) !== false;
  } catch {
    return false;
  }
}

/** Redraw placed widgets from the last saved snapshot. */
export function refreshStudyPlanWidget(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    return mod.refresh() !== false;
  } catch {
    return false;
  }
}
