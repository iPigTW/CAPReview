/**
 * Native bank store: downloaded JSON is cached in the app's document
 * directory (persistent, offline-capable) via expo-file-system.
 */
import { Directory, File, Paths } from 'expo-file-system';

export { downloadText } from './bankDownload';

function bankDirectory(): Directory {
  const dir = new Directory(Paths.document, 'capreview-bank');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function readCachedBankText(name: string): Promise<string | null> {
  try {
    const file = new File(bankDirectory(), name);
    if (!file.exists) return null;
    return await file.text();
  } catch {
    return null;
  }
}

export async function writeCachedBankText(name: string, text: string): Promise<void> {
  try {
    const file = new File(bankDirectory(), name);
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    await file.write(text);
  } catch {
    // Caching is best-effort; the in-memory copy still works for this launch.
  }
}
