/**
 * Friend nudge background notifications (Android / iOS).
 *
 * Uses LOCAL notifications plus a periodic background task (expo-background-task,
 * Android WorkManager / iOS BGTaskScheduler) that polls GET /api/friends with the
 * signed-in Firebase ID token and posts a system notification for each new unread
 * nudge. No remote push/FCM credentials are required, but Android controls the
 * exact timing (minimum ~15 minutes, may be delayed by Doze/battery saver).
 *
 * Polling also runs whenever the app fetches the friends overview (open friends
 * page / 我的 focus) so new nudges notify immediately while the app is active.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Linking, Platform } from 'react-native';

import {
  mergeNotifiedIds,
  selectNewUnreadNudges,
  type FriendsOverview,
} from '@/lib/friends';
import { getFreshIdToken } from '@/services/googleAuth';
import { getFriendsOverview } from '@/services/friends';

import type { FriendNotificationsStatus } from './friendsNotifications.types';

export type { FriendNotificationsStatus } from './friendsNotifications.types';

export const FRIEND_BACKGROUND_TASK = 'capreview-friend-nudge-background';
const CHANNEL_ID = 'friend-nudges';
const STORAGE_ENABLED = 'capreview.friends.notify.v1';
const STORAGE_NOTIFIED = 'capreview.friends.notified.v1';
const MIN_INTERVAL_MINUTES = 15;
// Numeric enum values from expo-notifications (avoids import/namespace false positives
// from the package's `export *` barrel while keeping the enum types).
const ANDROID_IMPORTANCE_HIGH = 6 as Notifications.AndroidImportance;
const ANDROID_VISIBILITY_PUBLIC = 1 as Notifications.AndroidNotificationVisibility;

let configured = false;
let taskDefined = false;
let responseHandled = false;

async function ensureChannelAsync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '好友讀書提醒',
      description: '好友提醒你讀書的系統通知',
      importance: ANDROID_IMPORTANCE_HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#F26B3A',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
      lockscreenVisibility: ANDROID_VISIBILITY_PUBLIC,
    });
  } catch {
    // Channel setup is best-effort; notifications fall back to the default channel.
  }
}

export function configureFriendNotifications(): void {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore when notifications are unavailable (e.g. unsupported runtime).
  }
  void ensureChannelAsync();
  try {
    Notifications.addNotificationResponseReceivedListener(() => {
      void Linking.openURL('capreview:///friends').catch(() => undefined);
    });
    void Notifications.getLastNotificationResponseAsync()
      .then(async (response) => {
        if (!response || responseHandled) return;
        responseHandled = true;
        try {
          await Notifications.clearLastNotificationResponseAsync();
        } catch {
          // Ignore stale response cleanup failures.
        }
        await Linking.openURL('capreview:///friends').catch(() => undefined);
      })
      .catch(() => undefined);
  } catch {
    // Listener setup is best-effort.
  }
}

async function readNotifiedIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_NOTIFIED);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function notifyFromOverview(overview: FriendsOverview): Promise<number> {
  try {
    if ((await AsyncStorage.getItem(STORAGE_ENABLED)) !== '1') return 0;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return 0;
    const unread = overview.nudges.filter((n) => !n.read);
    if (!unread.length) return 0;

    const seen = await readNotifiedIds();
    const fresh = selectNewUnreadNudges(unread, seen);
    if (!fresh.length) return 0;
    await ensureChannelAsync();

    const trigger: Notifications.NotificationTriggerInput =
      Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null;
    let shown = 0;
    for (const nudge of fresh) {
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `${nudge.fromEmoji} ${nudge.fromName} 提醒你讀書`,
            body: nudge.message,
            data: { url: 'capreview:///friends', nudgeId: nudge.id },
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
            color: '#164E4A',
          },
          trigger,
        });
        shown += 1;
      } catch {
        // Skip a single scheduling failure so other nudges can still notify.
      }
    }
    if (shown > 0) {
      const next = mergeNotifiedIds(seen, fresh.slice(0, shown).map((n) => n.id));
      await AsyncStorage.setItem(STORAGE_NOTIFIED, JSON.stringify(next));
    }
    return shown;
  } catch {
    return 0;
  }
}

/** Called after a foreground overview fetch; deduped across checks via AsyncStorage. */
export async function notifyNewFriendNudges(overview: FriendsOverview): Promise<number> {
  return notifyFromOverview(overview);
}

/** One background/foreground poll cycle. Returns false when disabled/signed out/offline. */
export async function pollFriendNudgesOnce(timeoutMs = 15000): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(STORAGE_ENABLED)) !== '1') return false;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;
    const token = await getFreshIdToken(timeoutMs);
    if (!token) return false;
    const overview = await getFriendsOverview(token);
    await notifyFromOverview(overview);
    return true;
  } catch {
    return false;
  }
}

export function defineFriendNudgeBackgroundTask(): void {
  if (taskDefined) return;
  taskDefined = true;
  try {
    TaskManager.defineTask(FRIEND_BACKGROUND_TASK, async () => {
      await pollFriendNudgesOnce(15000);
      return BackgroundTask.BackgroundTaskResult.Success;
    });
  } catch {
    // Already defined (e.g. Fast Refresh in development).
  }
}

export async function getFriendNotificationsStatus(): Promise<FriendNotificationsStatus> {
  try {
    if ((await AsyncStorage.getItem(STORAGE_ENABLED)) !== '1') return 'disabled';
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return 'denied';
    const registered = await TaskManager.isTaskRegisteredAsync(FRIEND_BACKGROUND_TASK);
    return registered ? 'enabled' : 'disabled';
  } catch {
    return 'disabled';
  }
}

export async function setFriendNotificationsEnabled(enabled: boolean): Promise<FriendNotificationsStatus> {
  try {
    if (!enabled) {
      await AsyncStorage.setItem(STORAGE_ENABLED, '0');
      try {
        if (await TaskManager.isTaskRegisteredAsync(FRIEND_BACKGROUND_TASK)) {
          await BackgroundTask.unregisterTaskAsync(FRIEND_BACKGROUND_TASK);
        }
      } catch {
        // Ignore unregister failures.
      }
      return 'disabled';
    }

    configureFriendNotifications();
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'denied';

    await ensureChannelAsync();
    const registered = await TaskManager.isTaskRegisteredAsync(FRIEND_BACKGROUND_TASK).catch(() => false);
    if (!registered) {
      await BackgroundTask.registerTaskAsync(FRIEND_BACKGROUND_TASK, {
        minimumInterval: MIN_INTERVAL_MINUTES,
      });
    }
    await AsyncStorage.setItem(STORAGE_ENABLED, '1');
    return 'enabled';
  } catch {
    try {
      await AsyncStorage.setItem(STORAGE_ENABLED, '0');
    } catch {
      // Ignore storage failures during cleanup.
    }
    return 'disabled';
  }
}

/** Re-register the periodic task after an app update/reboot when enabled. */
export async function restoreFriendBackgroundTask(): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(STORAGE_ENABLED)) !== '1') return;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    configureFriendNotifications();
    await ensureChannelAsync();
    const registered = await TaskManager.isTaskRegisteredAsync(FRIEND_BACKGROUND_TASK).catch(() => false);
    if (!registered) {
      await BackgroundTask.registerTaskAsync(FRIEND_BACKGROUND_TASK, {
        minimumInterval: MIN_INTERVAL_MINUTES,
      });
    }
  } catch {
    // Background task restore is best-effort.
  }
}

export async function openNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Ignore unsupported settings links.
  }
}

/** Immediate local notification used to verify permission/channel setup. */
export async function sendTestFriendNotification(): Promise<boolean> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;
    await ensureChannelAsync();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '📚 讀書提醒測試',
        body: '背景通知已開啟！好友提醒你會像這樣出現在通知欄。',
        data: { url: 'capreview:///friends' },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
        color: '#164E4A',
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
    return true;
  } catch {
    return false;
  }
}

// Defined/configured at module evaluation so the custom entry loads the task in
// headless background runs as well as in the normal app.
defineFriendNudgeBackgroundTask();
configureFriendNotifications();
