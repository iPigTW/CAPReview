/**
 * Native mascot pickers backed by expo-file-system's built-in file picker.
 * Uses only modules already present in existing 1.5.1 APKs (no new native
 * dependencies), so JS OTA updates cannot crash older installs.
 */
import { File } from 'expo-file-system';

import { inferMascotMime } from '@/lib/mascot';

import type { MascotPick } from './mascotStore.types';

function readProp<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

function toPicks(files: File[], fallbackMime: string): MascotPick[] {
  return files.map((file) => {
    const type = readProp(() => file.type || '', '');
    const rawName = readProp(() => file.name || '', '');
    const name = rawName || `mascot-${Date.now()}`;
    const size = readProp(() => {
      const value = file.size;
      return typeof value === 'number' && value > 0 ? value : 0;
    }, 0);
    return {
      name,
      mimeType: inferMascotMime(name, type) || fallbackMime,
      size,
      uri: file.uri,
    };
  });
}

export async function pickMascotImages(multiple: boolean): Promise<MascotPick[]> {
  if (multiple) {
    const res = await File.pickFileAsync({ mimeTypes: ['image/*'], multipleFiles: true });
    if (res.canceled || !res.result) return [];
    return toPicks(res.result, 'image/*');
  }
  const res = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (res.canceled || !res.result) return [];
  return toPicks([res.result], 'image/*');
}

export async function pickMascotAudioFiles(): Promise<MascotPick[]> {
  const res = await File.pickFileAsync({ mimeTypes: ['audio/*'], multipleFiles: true });
  if (res.canceled || !res.result) return [];
  return toPicks(res.result, 'audio/*');
}
