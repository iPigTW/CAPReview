/**
 * Thin wrapper around `expo-updates` for EAS Update (OTA).
 * Safe to import on Web, Expo Go, dev builds, and APKs built before
 * `eas update:configure` has linked an EAS project URL.
 */
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

export type UpdateCheckResult =
  | { status: 'unavailable'; message: string }
  | { status: 'up-to-date'; message: string }
  | { status: 'downloaded'; message: string }
  | { status: 'error'; message: string };

export type UpdateInfo = {
  enabled: boolean;
  channel: string | null;
  runtimeVersion: string | null;
  updateId: string | null;
};

/**
 * React hook exposing the native updates state machine (startup check /
 * download already in flight, or an update already downloaded and pending).
 * Use it in components so manual checks don't fight the automatic ON_LOAD
 * startup procedure.
 */
export function useUpdatesState() {
  return Updates.useUpdates();
}

/**
 * Translate the raw native exception chain into a short, readable message.
 * Android wraps failures as:
 *   "Call to function 'ExpoUpdates.checkForUpdateAsync' has been rejected.\n→ Caused by: Failed to check for update: … HTTP 404: …"
 */
export function friendlyUpdateError(err: unknown): string {
  const raw = err instanceof Error && err.message ? err.message : String(err ?? '');
  const causedBy = raw.split(/→\s*Caused by:/i).pop() || raw;
  const detail = causedBy
    .replace(/^Failed to (?:check|download new update) for update:\s*/i, '')
    .replace(/^Failed to download remote update\s*/i, '')
    .replace(/^Remote update request not successful\s*/i, '')
    .trim();

  if (/not supported when expo-updates is not enabled|not available in dev|isEnabled/i.test(detail)) {
    return '此安裝檔未啟用遠端更新，請安裝新版 APK';
  }
  const http = detail.match(/HTTP\s+(\d{3})/i)?.[1];
  if (http === '404' || http === '410') {
    return '更新伺服器暫時找不到此版本，請稍後再試';
  }
  if (http === '403') {
    return '更新伺服器拒絕連線（HTTP 403），請切換網路後再試';
  }
  if (http) {
    return `更新伺服器回應異常（HTTP ${http}），請稍後再試`;
  }
  if (/network|fetch|timeout|timed out|connect|unreachable|no address|unable to resolve/i.test(detail)) {
    return '無法連線檢查更新，請確認網路狀態';
  }
  if (/already.*(checking|downloading)|in progress/i.test(detail)) {
    return '更新正在背景下載中，請重新啟動 App 套用';
  }
  const short = detail.replace(/\s+/g, ' ').slice(0, 48);
  return short ? `檢查更新失敗：${short}` : '檢查更新失敗，請稍後再試';
}

export function getUpdateInfo(): UpdateInfo {
  if (Platform.OS === 'web') {
    return { enabled: false, channel: null, runtimeVersion: null, updateId: null };
  }
  return {
    enabled: Updates.isEnabled,
    channel: Updates.channel ?? null,
    runtimeVersion: Updates.runtimeVersion ?? null,
    updateId: Updates.updateId ?? null,
  };
}

export async function checkAndFetchUpdate(): Promise<UpdateCheckResult> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable', message: '網頁版重新整理即可取得最新版本' };
  }
  if (__DEV__ || !Updates.isEnabled) {
    return {
      status: 'unavailable',
      message: '此安裝檔尚未連結 EAS Update，請先完成設定後重新建置 APK',
    };
  }
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return { status: 'up-to-date', message: '目前已是最新版本' };
    }
    const fetched = await Updates.fetchUpdateAsync();
    if (fetched.isNew) {
      return { status: 'downloaded', message: '已下載新版本，重新啟動即可套用' };
    }
    return { status: 'up-to-date', message: '目前已是最新版本' };
  } catch (err) {
    return { status: 'error', message: friendlyUpdateError(err) };
  }
}

export async function reloadToApplyUpdate(): Promise<void> {
  if (Platform.OS === 'web' || !Updates.isEnabled) return;
  await Updates.reloadAsync();
}
