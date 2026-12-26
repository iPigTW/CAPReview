/**
 * Native (Android / iOS) Google Sign-In + Firebase Auth implementation.
 * Uses `@react-native-google-signin/google-signin` to obtain an ID token and
 * exchanges it with Firebase Auth persisted in AsyncStorage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import * as FirebaseAuth from 'firebase/auth';

import { GOOGLE_WEB_CLIENT_ID, getFirebaseApp, isFirebaseConfigured } from '@/config/firebase';

import { friendlyAuthError, toAuthUser, type AuthUser, type SignInResult } from './googleAuth.types';

export type { AuthUser, SignInResult } from './googleAuth.types';

let cachedAuth: FirebaseAuth.Auth | null = null;
let googleConfigured = false;

type RNPersistenceFn = (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;

function getNativeAuth(): FirebaseAuth.Auth {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseApp();
  const getRNPersistence = (
    FirebaseAuth as unknown as { getReactNativePersistence?: RNPersistenceFn }
  ).getReactNativePersistence;
  try {
    cachedAuth = getRNPersistence
      ? FirebaseAuth.initializeAuth(app, { persistence: getRNPersistence(AsyncStorage) })
      : FirebaseAuth.getAuth(app);
  } catch {
    // Already initialized (e.g. Fast Refresh).
    cachedAuth = FirebaseAuth.getAuth(app);
  }
  return cachedAuth;
}

function ensureGoogleConfigured() {
  if (googleConfigured || !GOOGLE_WEB_CLIENT_ID) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  googleConfigured = true;
}

export function subscribeAuthState(callback: (user: AuthUser | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  try {
    ensureGoogleConfigured();
    return FirebaseAuth.onAuthStateChanged(getNativeAuth(), (user) => callback(toAuthUser(user)));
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
    ensureGoogleConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) {
      return { ok: false, cancelled: true };
    }
    const idToken = response.data.idToken;
    if (!idToken) {
      return {
        ok: false,
        cancelled: false,
        message: '未取得 Google 驗證憑證，請確認 EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID 設定。',
      };
    }
    const credential = FirebaseAuth.GoogleAuthProvider.credential(idToken);
    const cred = await FirebaseAuth.signInWithCredential(getNativeAuth(), credential);
    const user = toAuthUser(cred.user);
    if (!user) return { ok: false, cancelled: false, message: '未取得 Google 帳號資訊。' };
    return { ok: true, user };
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        return { ok: false, cancelled: true };
      }
      if (err.code === statusCodes.IN_PROGRESS) {
        return { ok: false, cancelled: true };
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { ok: false, cancelled: false, message: '裝置上的 Google Play 服務不可用或版本過舊。' };
      }
    }
    return { ok: false, cancelled: false, message: friendlyAuthError(err) };
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  try {
    ensureGoogleConfigured();
    await GoogleSignin.signOut();
  } catch {
    // Ignore if Google session was already cleared.
  }
  try {
    await FirebaseAuth.signOut(getNativeAuth());
  } catch {
    // Ignore network errors on sign-out.
  }
}

/** Current Firebase ID token (auto-refreshed) for authenticated API calls. */
export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const user = getNativeAuth().currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Wait until Firebase finishes restoring the persisted user (headless
 * background tasks can start before Auth is hydrated), then return an ID token.
 */
export async function getFreshIdToken(timeoutMs = 10000): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const auth = getNativeAuth();
    if (!auth.currentUser) {
      await new Promise<void>((resolve) => {
        let done = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let unsubscribe: (() => void) | undefined;
        const finish = () => {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          try {
            unsubscribe?.();
          } catch {
            // Ignore unsubscribe failures.
          }
          resolve();
        };
        try {
          unsubscribe = FirebaseAuth.onAuthStateChanged(auth, finish, finish);
        } catch {
          finish();
          return;
        }
        timer = setTimeout(finish, Math.max(1000, timeoutMs));
      });
    }
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}
