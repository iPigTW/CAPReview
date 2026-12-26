/**
 * Firebase configuration read from Expo public environment variables.
 *
 * When the required variables are absent the app stays fully offline without
 * throwing errors, and the Sync screen guides the user through setup.
 */
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { Platform } from 'react-native';

export const FIREBASE_CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim() || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim() || '',
};

/** Web OAuth 2.0 Client ID (required on Android/iOS for Google Sign-In idToken). */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '';

const REQUIRED_ENV_ENTRIES: { env: string; value: string; nativeOnly?: boolean }[] = [
  { env: 'EXPO_PUBLIC_FIREBASE_API_KEY', value: FIREBASE_CONFIG.apiKey },
  { env: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', value: FIREBASE_CONFIG.authDomain },
  { env: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID', value: FIREBASE_CONFIG.projectId },
  { env: 'EXPO_PUBLIC_FIREBASE_APP_ID', value: FIREBASE_CONFIG.appId },
  { env: 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', value: GOOGLE_WEB_CLIENT_ID, nativeOnly: true },
];

export function getMissingFirebaseKeys(): string[] {
  const isNative = Platform.OS !== 'web';
  return REQUIRED_ENV_ENTRIES.filter((item) => (!item.nativeOnly || isNative) && !item.value).map(
    (item) => item.env,
  );
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseKeys().length === 0;
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase 尚未設定');
  }
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  return cachedApp;
}

export function getFirebaseDb(): Firestore {
  if (cachedDb) return cachedDb;
  cachedDb = getFirestore(getFirebaseApp());
  return cachedDb;
}
