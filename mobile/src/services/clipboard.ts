/**
 * Clipboard helper (expo-clipboard works on Android, iOS and Web).
 * Returns false when the platform denies clipboard access so callers can show
 * a friendly failure message instead of throwing.
 */
import * as Clipboard from 'expo-clipboard';

export async function copyToClipboard(text: string): Promise<boolean> {
  const value = String(text ?? '').trim();
  if (!value) return false;
  try {
    return await Clipboard.setStringAsync(value);
  } catch {
    return false;
  }
}
