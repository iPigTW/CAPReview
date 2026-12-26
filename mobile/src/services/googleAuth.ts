/**
 * Web Google Sign-In + Firebase Auth implementation.
 * Native Android/iOS builds resolve `googleAuth.native.ts` instead.
 */
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';

import { getFirebaseApp, isFirebaseConfigured } from '@/config/firebase';

import {
  extractErrorCode,
  friendlyAuthError,
  toAuthUser,
  type AuthUser,
  type SignInResult,
} from './googleAuth.types';

export type { AuthUser, SignInResult } from './googleAuth.types';

let cachedAuth: Auth | null = null;

function getWebAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

export function subscribeAuthState(callback: (user: AuthUser | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  try {
    return onAuthStateChanged(getWebAuth(), (user) => callback(toAuthUser(user)));
  } catch {
    callback(null);
    return () => {};
  }
}

export async function signInWithGoogle(): Promise<SignInResult> {
  if (!isFirebaseConfigured()) {
    return { ok: false, cancelled: false, message: 'Firebase 尚未設定，請先完成設定。' };
  }
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(getWebAuth(), provider);
    const user = toAuthUser(cred.user);
    if (!user) return { ok: false, cancelled: false, message: '未取得 Google 帳號資訊。' };
    return { ok: true, user };
  } catch (err) {
    const code = extractErrorCode(err);
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, cancelled: true };
    }
    return { ok: false, cancelled: false, message: friendlyAuthError(err) };
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  try {
    await firebaseSignOut(getWebAuth());
  } catch {
    // Ignore sign-out errors while offline; local state remains intact.
  }
}

/** Current Firebase ID token (auto-refreshed) for authenticated API calls. */
export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const user = getWebAuth().currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Native background tasks may start before Firebase finishes restoring the
 * persisted user; this wrapper waits for the first auth-state emission.
 * Web has no background task runner, so this simply delegates to getIdToken().
 */
export async function getFreshIdToken(timeoutMs = 10000): Promise<string | null> {
  void timeoutMs;
  return getIdToken();
}
