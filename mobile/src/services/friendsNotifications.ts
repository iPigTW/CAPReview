/**
 * Web/default implementation of friend nudge notifications: no-op.
 * Metro resolves `friendsNotifications.native.ts` on Android/iOS, where local
 * notifications + a WorkManager/BGTaskScheduler polling task are available.
 */
import type { FriendsOverview } from '@/lib/friends';

import type { FriendNotificationsStatus } from './friendsNotifications.types';

export type { FriendNotificationsStatus } from './friendsNotifications.types';

export function defineFriendNudgeBackgroundTask(): void {}
export function configureFriendNotifications(): void {}
export async function restoreFriendBackgroundTask(): Promise<void> {}
export async function getFriendNotificationsStatus(): Promise<FriendNotificationsStatus> {
  return 'unsupported';
}
export async function setFriendNotificationsEnabled(_enabled: boolean): Promise<FriendNotificationsStatus> {
  return 'unsupported';
}
export async function openNotificationSettings(): Promise<void> {}
export async function sendTestFriendNotification(): Promise<boolean> {
  return false;
}
export async function notifyNewFriendNudges(_overview: FriendsOverview): Promise<number> {
  return 0;
}
export async function pollFriendNudgesOnce(): Promise<boolean> {
  return false;
}
