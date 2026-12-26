/**
 * Cloud question-bank endpoints.
 *
 * Static JSON (curriculum + past-exam bank) and original-paper images live
 * under `/bank` on Cloudflare Pages instead of being bundled into the APK.
 * Web uses the same-origin relative path; native uses the production site by
 * default (override with EXPO_PUBLIC_BANK_BASE_URL for a staging mirror).
 */
import { Platform } from 'react-native';

const DEFAULT_REMOTE_BANK = 'https://capreview.pages.dev/bank';
const configured = process.env.EXPO_PUBLIC_BANK_BASE_URL?.trim();

export const BANK_BASE_URL = (configured || (Platform.OS === 'web' ? '/bank' : DEFAULT_REMOTE_BANK)).replace(/\/+$/, '');
export const BANK_IMAGE_BASE_URL = `${BANK_BASE_URL}/img/`;

export type CloudBankFile = { path: string; bytes: number; sha256: string };

export type CloudBankManifest = {
  v: 1;
  version: string;
  generatedAt?: string;
  curriculum: CloudBankFile;
  exams: CloudBankFile;
  images?: { base: string; files: number; bytes: number };
};

export function bankFileUrl(path: string): string {
  return `${BANK_BASE_URL}/${String(path).replace(/^\/+/, '')}`;
}

/** Public URL of an original-paper image (file is relative to cloud/bank/img). */
export function bankImageUrl(file: string): string {
  return `${BANK_IMAGE_BASE_URL}${String(file).replace(/^\/+/, '')}`;
}

/** Shared-bank API origin: same host as the bank when remote, otherwise same-origin /api. */
const apiOrigin = /^https?:\/\//i.test(BANK_BASE_URL) ? BANK_BASE_URL.replace(/\/bank\/?$/i, '') : '';
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || `${apiOrigin}/api`).replace(/\/+$/, '');
export const SHARED_BANKS_API_URL = `${API_BASE_URL}/shared-banks`;
export const ADMIN_SHARED_BANKS_API_URL = `${API_BASE_URL}/admin/shared-banks`;
export const ADMIN_ME_API_URL = `${API_BASE_URL}/admin/me`;
export const FRIENDS_API_URL = `${API_BASE_URL}/friends`;
