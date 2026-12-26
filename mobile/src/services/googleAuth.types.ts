import type { User } from 'firebase/auth';

export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
};

export type SignInResult =
  | { ok: true; user: AuthUser }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

export function toAuthUser(user: User | null): AuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email ?? null,
    displayName: user.displayName ?? null,
    photoURL: user.photoURL ?? null,
  };
}

export function extractErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    if (typeof code === 'number') return String(code);
  }
  return '';
}

export function friendlyAuthError(err: unknown): string {
  const code = extractErrorCode(err);
  if (code === 'auth/network-request-failed' || code === 'unavailable') {
    return '無法連線，請確認網路狀態後再試。';
  }
  if (code === 'auth/unauthorized-domain') {
    return '此網域尚未加入 Firebase 授權網域。';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase 尚未啟用 Google 登入。';
  }
  if (code === 'auth/popup-blocked') {
    return '登入視窗被瀏覽器攔截，請允許彈出視窗。';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return 'Firebase 設定有誤，請檢查 .env 參數。';
  }
  if (err instanceof Error && err.message) {
    return `登入失敗：${err.message}`;
  }
  return '登入失敗，請稍後再試。';
}
