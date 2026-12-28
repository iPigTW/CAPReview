/**
 * Native mascot storage: selected images/audio are copied into the app's
 * document directory (`capreview-mascot/`) so they stay available offline and
 * across restarts. Metadata + persistent file URIs live in AsyncStorage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import {
  MASCOT_AUDIO_MAX_BYTES,
  MASCOT_IMAGE_MAX_BYTES,
  MASCOT_MAX_REACTIONS,
  MASCOT_MAX_SOUNDS,
  MASCOT_NAME_MAX,
  MASCOT_STORAGE_KEY,
  detectImageMimeFromBytes,
  detectImageTransparency,
  emptyMascotState,
  inferMascotMime,
  normalizeMascotState,
  removeMascotMetaItem,
  validateMascotFile,
  type MascotAsset,
  type MascotAssetMeta,
  type MascotState,
} from '@/lib/mascot';

import type {
  MascotBatchResult,
  MascotImageResult,
  MascotPick,
} from './mascotStore.types';

export type {
  MascotBatchResult,
  MascotImageResult,
  MascotPick,
} from './mascotStore.types';

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/webm': 'weba',
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanName(raw: unknown, fallback: string): string {
  const name = String(raw ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  return (name || fallback).slice(0, MASCOT_NAME_MAX);
}

function mascotDirectory(): Directory {
  const dir = new Directory(Paths.document, 'capreview-mascot');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function extensionFor(name: string, mimeType: string, kind: 'image' | 'audio'): string {
  const fromName = /\.([a-zA-Z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase() ?? '';
  if (fromName) return fromName;
  const mapped = MIME_EXT[mimeType];
  if (mapped) return mapped;
  return kind === 'image' ? 'img' : 'audio';
}

async function copyIntoStore(
  sourceUri: string,
  meta: MascotAssetMeta,
  kind: 'image' | 'audio',
): Promise<string> {
  const dir = mascotDirectory();
  const ext = extensionFor(meta.name, meta.mimeType, kind);
  const dest = new File(dir, `${meta.id}.${ext}`);
  try {
    const src = new File(sourceUri);
    await src.copy(dest, { overwrite: true });
    return dest.uri;
  } catch {
    // Fallback for providers where direct copy fails: read bytes then write.
    const src = new File(sourceUri);
    const bytes = await src.bytes();
    if (!dest.exists) dest.create({ intermediates: true, overwrite: true });
    await dest.write(bytes);
    return dest.uri;
  }
}

async function deleteStoredUri(uri: string): Promise<void> {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Deleting a missing/unreadable file is harmless.
  }
}

async function readState(): Promise<MascotState> {
  try {
    const raw = await AsyncStorage.getItem(MASCOT_STORAGE_KEY);
    if (!raw) return emptyMascotState();
    return normalizeMascotState(JSON.parse(raw));
  } catch {
    return emptyMascotState();
  }
}

async function writeState(state: MascotState): Promise<void> {
  await AsyncStorage.setItem(MASCOT_STORAGE_KEY, JSON.stringify(state));
}

function fileSizeOf(uri: string, fallback: number): number {
  if (fallback > 0) return fallback;
  try {
    const size = new File(uri).size;
    return typeof size === 'number' && size > 0 ? size : 0;
  } catch {
    return 0;
  }
}

function fallbackFileName(kind: 'image' | 'audio', mimeType: string): string {
  const ext = kind === 'image'
    ? (MIME_EXT[mimeType] || 'png')
    : (MIME_EXT[mimeType] || 'm4a');
  return `${kind === 'image' ? 'mascot' : 'mascot-sound'}-${Date.now()}.${ext}`;
}

async function prepareNativePick(
  file: MascotPick,
  kind: 'image' | 'audio',
  prefix: string,
): Promise<{ meta: MascotAssetMeta; error?: string }> {
  let bytes: Uint8Array | null = null;
  if (kind === 'image') {
    try {
      bytes = await new File(file.uri).bytes();
    } catch {
      bytes = null;
    }
  }
  let mimeType = file.mimeType && !file.mimeType.endsWith('/*')
    ? file.mimeType.toLowerCase()
    : '';
  if ((!mimeType || !mimeType.includes('/')) && bytes) {
    mimeType = detectImageMimeFromBytes(bytes);
  }
  let name = cleanName(file.name, '');
  if (!name) name = fallbackFileName(kind, mimeType);
  if (kind === 'image' && (!name.includes('.') || !mimeType)) {
    const detected = bytes ? detectImageMimeFromBytes(bytes) : '';
    if (detected) {
      mimeType = mimeType || detected;
      if (!name.includes('.')) name = `${name}.${MIME_EXT[detected] || 'png'}`;
    }
  }
  mimeType = inferMascotMime(name, mimeType);
  if (!mimeType) mimeType = kind === 'image' ? 'image/png' : 'audio/mpeg';
  const size = fileSizeOf(file.uri, file.size);
  const error = validateMascotFile(kind, { name, mimeType, size });
  if (error) {
    return { meta: { id: '', name, mimeType, size, createdAt: Date.now() }, error };
  }
  const transparent = kind === 'image' && bytes
    ? detectImageTransparency(bytes, mimeType, name)
    : false;
  return {
    meta: {
      id: makeId(prefix),
      name,
      mimeType,
      size,
      createdAt: Date.now(),
      ...(transparent ? { transparent: true } : {}),
    },
  };
}

function withUri(base: MascotAssetMeta, uri: string): MascotAsset {
  return { ...base, uri };
}

export async function loadMascotState(): Promise<MascotState> {
  return readState();
}

export async function saveMascotImageFile(file: MascotPick): Promise<MascotImageResult> {
  const state = await readState();
  const prepared = await prepareNativePick(file, 'image', 'mimg');
  if (prepared.error) return { state, error: prepared.error };
  const oldUri = state.image?.uri ?? '';
  try {
    const uri = await copyIntoStore(file.uri, prepared.meta, 'image');
    const next: MascotState = {
      ...state,
      image: withUri(prepared.meta, uri),
      updatedAt: Math.max(Date.now(), state.updatedAt + 1),
    };
    await writeState(next);
    if (oldUri) await deleteStoredUri(oldUri);
    return { state: next };
  } catch {
    return { state, error: '無法儲存吉祥物圖片，請檢查儲存空間後再試' };
  }
}

async function addNativeAssets(
  files: MascotPick[],
  kind: 'sounds' | 'reactions',
): Promise<MascotBatchResult> {
  let state = await readState();
  const rejected: string[] = [];
  let added = 0;
  const limit = kind === 'sounds' ? MASCOT_MAX_SOUNDS : MASCOT_MAX_REACTIONS;
  for (const file of files) {
    const prepared = await prepareNativePick(file, kind === 'sounds' ? 'audio' : 'image', kind === 'sounds' ? 'msnd' : 'mimg');
    if (prepared.error) {
      rejected.push(`${cleanName(file.name, '檔案')}：${prepared.error}`);
      continue;
    }
    if (state[kind].length >= limit) {
      rejected.push(`${prepared.meta.name}：最多 ${limit} 個${kind === 'sounds' ? '音效' : '點擊圖片'}`);
      continue;
    }
    try {
      const uri = await copyIntoStore(file.uri, prepared.meta, kind === 'sounds' ? 'audio' : 'image');
      state = {
        ...state,
        [kind]: [...state[kind], withUri(prepared.meta, uri)],
        updatedAt: Math.max(Date.now(), state.updatedAt + 1),
      };
      added += 1;
    } catch {
      rejected.push(`${prepared.meta.name}：無法儲存檔案`);
    }
  }
  if (added) {
    try {
      await writeState(state);
    } catch {
      return { state: await readState(), added: 0, rejected: [...rejected, '無法儲存吉祥物設定'] };
    }
  }
  return { state, added, rejected };
}

export function addMascotSoundFiles(files: MascotPick[]): Promise<MascotBatchResult> {
  return addNativeAssets(files, 'sounds');
}

export function addMascotReactionFiles(files: MascotPick[]): Promise<MascotBatchResult> {
  return addNativeAssets(files, 'reactions');
}

export async function removeMascotFile(
  kind: 'image' | 'sounds' | 'reactions',
  id: string,
): Promise<MascotState> {
  const state = await readState();
  const metaLike = {
    image: state.image ? { id: state.image.id, name: state.image.name, mimeType: state.image.mimeType, size: state.image.size, createdAt: state.image.createdAt } : null,
    sounds: state.sounds.map(({ uri: _uri, ...rest }) => rest),
    reactions: state.reactions.map(({ uri: _uri, ...rest }) => rest),
    updatedAt: state.updatedAt,
  };
  const removed = removeMascotMetaItem(metaLike, kind, id, Date.now());
  if (!removed.removed) return state;
  const removedAsset =
    kind === 'image'
      ? state.image
      : state[kind].find((a) => a.id === id) ?? null;
  const next: MascotState =
    kind === 'image'
      ? { ...state, image: null, updatedAt: removed.meta.updatedAt }
      : {
          ...state,
          [kind]: state[kind].filter((a) => a.id !== id),
          updatedAt: removed.meta.updatedAt,
        };
  try {
    await writeState(next);
  } catch {
    // Keep in-memory removal even if persistence failed.
  }
  if (removedAsset?.uri) await deleteStoredUri(removedAsset.uri);
  return next;
}

export async function clearMascotFiles(): Promise<MascotState> {
  const state = await readState();
  const uris = [
    ...(state.image ? [state.image.uri] : []),
    ...state.sounds.map((a) => a.uri),
    ...state.reactions.map((a) => a.uri),
  ];
  for (const uri of uris) await deleteStoredUri(uri);
  try {
    await AsyncStorage.removeItem(MASCOT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup failure.
  }
  return emptyMascotState();
}

export const MASCOT_NATIVE_LIMITS = {
  imageMaxBytes: MASCOT_IMAGE_MAX_BYTES,
  audioMaxBytes: MASCOT_AUDIO_MAX_BYTES,
  maxSounds: MASCOT_MAX_SOUNDS,
  maxReactions: MASCOT_MAX_REACTIONS,
};
