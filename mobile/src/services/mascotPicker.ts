/**
 * Cross-platform file pickers for the custom mascot feature.
 * Images use expo-image-picker; sounds use expo-document-picker with
 * `multiple: true` so several audio files can be selected at once.
 */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { inferMascotMime } from '@/lib/mascot';

import type { MascotPick } from './mascotStore.types';

function fallbackName(prefix: string, mimeType: string): string {
  const ext = mimeType.startsWith('image/')
    ? mimeType.slice('image/'.length).replace('jpeg', 'jpg')
    : mimeType.startsWith('audio/')
      ? mimeType.slice('audio/'.length).replace('mpeg', 'mp3')
      : 'bin';
  return `${prefix}-${Date.now()}.${ext || 'bin'}`;
}

export async function pickMascotImages(multiple: boolean): Promise<MascotPick[]> {
  const perm = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) {
    const asked = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!asked.granted) throw new Error('需要相簿權限才能上傳吉祥物圖片');
  } else if (!perm.granted) {
    throw new Error('需要相簿權限才能上傳吉祥物圖片');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: multiple,
    quality: 1,
  });
  if (result.canceled) return [];
  return result.assets.map((asset, index) => {
    const file = asset.file;
    const name = asset.fileName || file?.name || fallbackName(multiple ? `mascot-${index + 1}` : 'mascot', asset.mimeType || file?.type || 'image/png');
    const mimeType = inferMascotMime(name, asset.mimeType || file?.type || '');
    const size = asset.fileSize ?? file?.size ?? 0;
    return { name, mimeType, size, uri: asset.uri, blob: file };
  });
}

export async function pickMascotAudioFiles(): Promise<MascotPick[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: true,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return [];
  return result.assets.map((asset) => {
    const file = asset.file;
    const name = asset.name || file?.name || fallbackName('mascot-sound', asset.mimeType || file?.type || 'audio/mpeg');
    const mimeType = inferMascotMime(name, asset.mimeType || file?.type || '');
    const size = asset.size ?? file?.size ?? 0;
    return { name, mimeType, size, uri: asset.uri, blob: file };
  });
}
