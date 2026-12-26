/**
 * Cloud Firestore progress synchronization service.
 * Document layout: `users/{uid}/data/progress`.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore';

import { getFirebaseDb, isFirebaseConfigured } from '@/config/firebase';
import type { AppState } from '@/lib/core';
import {
  buildCloudDoc,
  mergeCloudData,
  normalizeCloudDoc,
  stateFingerprint,
  type CloudProgressDoc,
  type SyncMeta,
} from '@/lib/sync';

import { extractErrorCode } from './googleAuth.types';

export type SyncOutcome = {
  state: AppState;
  meta: SyncMeta;
  changedLocal: boolean;
  pushedRemote: boolean;
};

function progressDocRef(uid: string) {
  return doc(getFirebaseDb(), 'users', uid, 'data', 'progress');
}

export function isOfflineError(err: unknown): boolean {
  const code = extractErrorCode(err);
  if (
    code === 'unavailable' ||
    code === 'network-request-failed' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded'
  ) {
    return true;
  }
  if (err instanceof Error) {
    return /offline|network|fetch failed/i.test(err.message);
  }
  return false;
}

export function friendlySyncError(err: unknown): string {
  const code = extractErrorCode(err);
  if (isOfflineError(err)) return '目前離線，進度已保存在本機，連上網路後會自動同步。';
  if (code === 'permission-denied') return 'Firestore 權限不足，請檢查安全性規則設定。';
  if (code === 'unauthenticated') return '登入狀態已過期，請重新登入 Google 帳號。';
  if (code === 'resource-exhausted') return '同步次數已達今日上限，請稍後再試。';
  if (err instanceof Error && err.message) return `同步失敗：${err.message}`;
  return '同步失敗，請稍後再試。';
}

export async function pullCloudDoc(uid: string): Promise<CloudProgressDoc | null> {
  const snap = await getDoc(progressDocRef(uid));
  if (!snap.exists()) return null;
  return normalizeCloudDoc(snap.data());
}

export async function pushCloudDoc(uid: string, payload: CloudProgressDoc): Promise<void> {
  await setDoc(progressDocRef(uid), payload);
}

/**
 * Pull remote doc, merge with local state/tombstones, and push back if needed.
 * Throws Firestore errors so the caller can reflect offline/error state cleanly.
 */
export async function syncWithCloud(
  uid: string,
  localState: AppState,
  localMeta: SyncMeta,
): Promise<SyncOutcome> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase 尚未設定');
  }
  const remote = await pullCloudDoc(uid);
  const merged = mergeCloudData(localState, localMeta, remote);
  const nextMeta: SyncMeta = {
    updatedAt: merged.updatedAt,
    resetAt: merged.resetAt,
    tombstones: merged.tombstones,
    lastSyncedAt: Date.now(),
    lastSyncedHash: stateFingerprint(merged.state),
    lastSyncedUid: uid,
  };
  if (merged.shouldPush) {
    const payload = buildCloudDoc(merged.state, {
      ...nextMeta,
      updatedAt: Math.max(nextMeta.updatedAt, Date.now()),
    });
    nextMeta.updatedAt = payload.updatedAt;
    await pushCloudDoc(uid, payload);
  }
  return {
    state: merged.state,
    meta: nextMeta,
    changedLocal: merged.changedLocal,
    pushedRemote: merged.shouldPush,
  };
}
