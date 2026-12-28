/**
 * Native mascot pickers backed by expo-file-system's built-in file picker.
 * Uses only modules already present in existing 1.5.1 APKs (no new native
 * dependencies), so JS OTA updates cannot crash older installs.
 */
import { File } from 'expo-file-system';

import { inferMascotMime } from '@/lib/mascot';

import type { MascotPick } from './mascotStore.types';

function toPicks(files: File[]): MascotPick[] {
  return files.map((file) => {
    const name = file.name || `mascot-${Date.now()}`;
    let size = 0;
    try {
      const value = file.size;
      size = typeof value === 'number' && value > 0 ? value : 0;
    } catch {
      size = 0;
    }
    return {
      name,
      mimeType: inferMascotMime(name, ''),
      size,
      uri: file.uri,
    };
  });
}

export async function pickMascotImages(multiple: boolean): Promise<MascotPick[]> {
  if (multiple) {
    const res = await File.pickFileAsync({ mimeTypes: ['image/*'], multipleFiles: true });
    if (res.canceled || !res.result) return [];
    return toPicks(res.result);
  }
  const res = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (res.canceled || !res.result) return [];
  return toPicks([res.result]);
}

export async function pickMascotAudioFiles(): Promise<MascotPick[]> {
  const res = await File.pickFileAsync({ mimeTypes: ['audio/*'], multipleFiles: true });
  if (res.canceled || !res.result) return [];
  return toPicks(res.result);
}
