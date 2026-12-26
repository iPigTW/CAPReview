import type { TagVariant } from '@/components/ui';
import { fmtDateTime } from '@/lib/core';
import type { SyncContextValue } from '@/store/store';

export function describeSyncStatus(sync: SyncContextValue): {
  label: string;
  variant: TagVariant;
  detail: string;
} {
  if (!sync.configured || sync.status === 'unconfigured') {
    return {
      label: '尚未設定',
      variant: 'gold',
      detail: '填入 Firebase 設定後即可啟用 Google 雲端同步',
    };
  }
  if (sync.status === 'signing-in') {
    return {
      label: '登入中…',
      variant: 'soft',
      detail: '正在連線到 Google 帳號…',
    };
  }
  if (!sync.user) {
    return {
      label: '未登入',
      variant: 'gray',
      detail: '登入後可自動備份並跨裝置同步學習進度',
    };
  }
  if (sync.status === 'syncing') {
    return {
      label: '同步中…',
      variant: 'soft',
      detail: '正在與 Cloud Firestore 合併學習資料…',
    };
  }
  if (sync.status === 'offline') {
    return {
      label: '目前離線',
      variant: 'gold',
      detail: sync.lastSyncedAt
        ? `上次同步：${fmtDateTime(sync.lastSyncedAt)}・恢復連線後自動同步`
        : '進度已保存在本機，恢復連線後自動同步',
    };
  }
  if (sync.status === 'error') {
    return {
      label: '同步失敗',
      variant: 'bad',
      detail: sync.error || '請稍後再試一次',
    };
  }
  if (sync.pendingChanges) {
    return {
      label: '待同步',
      variant: 'accent',
      detail: sync.lastSyncedAt
        ? `有尚未上傳的變更・上次同步：${fmtDateTime(sync.lastSyncedAt)}`
        : '有尚未上傳的變更，即將自動同步',
    };
  }
  return {
    label: '已同步',
    variant: 'ok',
    detail: sync.lastSyncedAt
      ? `上次同步：${fmtDateTime(sync.lastSyncedAt)}`
      : '已連線至 Google 帳號',
  };
}
