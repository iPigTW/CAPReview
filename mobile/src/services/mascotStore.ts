/**
 * Web mascot storage: file blobs live in IndexedDB (`capreview-mascot-db`)
 * and lightweight metadata lives in AsyncStorage (`capreview.mascot.v1`).
 * Blob URLs are recreated on load so uploaded images/audio survive reloads
 * without stuffing large base64 payloads into localStorage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  MASCOT_AUDIO_MAX_BYTES,
  MASCOT_IMAGE_MAX_BYTES,
  MASCOT_MAX_REACTIONS,
  MASCOT_MAX_SOUNDS,
  MASCOT_NAME_MAX,
  MASCOT_STORAGE_KEY,
  addMascotMetaItems,
  detectImageMimeFromBytes,
  detectImageTransparency,
  emptyMascotState,
  inferMascotMime,
  normalizeMascotMeta,
  removeMascotMetaItem,
  resolveMascotState,
  setMascotImageMeta,
  validateMascotFile,
  type MascotAssetMeta,
  type MascotMetaState,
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

const DB_NAME = 'capreview-mascot-db';
const STORE = 'files';
const objectUrls = new Map<string, string>();
let memoryFallback = new Map<string, Blob>();

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanName(raw: unknown, fallback: string): string {
  const name = String(raw ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  return (name || fallback).slice(0, MASCOT_NAME_MAX);
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function putBlob(id: string, blob: Blob): Promise<void> {
  if (!hasIndexedDb()) {
    memoryFallback.set(id, blob);
    return;
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('IndexedDB put failed'));
    };
  });
}

async function getBlob(id: string): Promise<Blob | null> {
  if (!hasIndexedDb()) return memoryFallback.get(id) ?? null;
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('IndexedDB get failed'));
      };
    });
  } catch {
    return null;
  }
}

async function deleteBlob(id: string): Promise<void> {
  memoryFallback.delete(id);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Removing a missing blob is harmless.
  }
}

async function clearBlobs(): Promise<void> {
  memoryFallback.clear();
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cleanup failures; metadata is cleared regardless.
  }
}

async function readMeta(): Promise<MascotMetaState> {
  try {
    const raw = await AsyncStorage.getItem(MASCOT_STORAGE_KEY);
    if (!raw) return normalizeMascotMeta(null);
    return normalizeMascotMeta(JSON.parse(raw));
  } catch {
    return normalizeMascotMeta(null);
  }
}

async function writeMeta(meta: MascotMetaState): Promise<void> {
  await AsyncStorage.setItem(MASCOT_STORAGE_KEY, JSON.stringify(meta));
}

async function resolveState(meta: MascotMetaState): Promise<MascotState> {
  const nextUrls = new Map<string, string>();
  const all: MascotAssetMeta[] = [
    ...(meta.image ? [meta.image] : []),
    ...meta.sounds,
    ...meta.reactions,
  ];
  for (const item of all) {
    let url = objectUrls.get(item.id);
    if (!url) {
      const blob = await getBlob(item.id);
      if (!blob) continue;
      url = URL.createObjectURL(blob);
    }
    nextUrls.set(item.id, url);
  }
  for (const [id, url] of objectUrls) {
    if (!nextUrls.has(id)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoked URLs.
      }
      objectUrls.delete(id);
    }
  }
  for (const [id, url] of nextUrls) objectUrls.set(id, url);
  return resolveMascotState(meta, (asset) => nextUrls.get(asset.id) ?? null);
}

async function readBlobForPick(file: MascotPick): Promise<Blob> {
  if (file.blob) return file.blob;
  const res = await fetch(file.uri);
  return await res.blob();
}

async function preparePick(
  file: MascotPick,
  kind: 'image' | 'audio',
): Promise<{ blob: Blob; name: string; meta: MascotAssetMeta } | { error: string }> {
  const name = cleanName(file.name, kind === 'image' ? 'mascot-image' : 'mascot-audio');
  try {
    const blob = await readBlobForPick(file);
    let mimeType = inferMascotMime(name, file.mimeType || blob.type);
    let transparent = false;
    if (kind === 'image') {
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (!mimeType || mimeType.endsWith('/*')) {
          mimeType = detectImageMimeFromBytes(bytes) || mimeType;
        }
        transparent = detectImageTransparency(bytes, mimeType, name);
      } catch {
        transparent = false;
      }
    }
    if (!mimeType) mimeType = kind === 'image' ? 'image/*' : 'audio/*';
    const size = blob.size || file.size;
    const error = validateMascotFile(kind, { name, mimeType, size });
    if (error) return { error };
    const stat = Math.max(size, 0);
    return {
      blob,
      name,
      meta: {
        id: makeId(kind === 'image' ? 'mimg' : 'msnd'),
        name,
        mimeType,
        size: stat,
        createdAt: Date.now(),
        ...(transparent ? { transparent: true } : {}),
      },
    };
  } catch {
    return { error: '無法讀取這個檔案' };
  }
}

export async function loadMascotState(): Promise<MascotState> {
  const meta = await readMeta();
  return resolveState(meta);
}

export async function saveMascotImageFile(file: MascotPick): Promise<MascotImageResult> {
  const meta = await readMeta();
  const prepared = await preparePick(file, 'image');
  if ('error' in prepared) {
    return { state: await resolveState(meta), error: prepared.error };
  }
  const oldId = meta.image?.id ?? null;
  try {
    await putBlob(prepared.meta.id, prepared.blob);
    const next = setMascotImageMeta(meta, prepared.meta, Date.now());
    await writeMeta(next);
    if (oldId && oldId !== prepared.meta.id) await deleteBlob(oldId);
    return { state: await resolveState(next) };
  } catch {
    await deleteBlob(prepared.meta.id);
    return { state: await resolveState(meta), error: '無法儲存吉祥物圖片，請再試一次' };
  }
}

async function addAssets(
  files: MascotPick[],
  kind: 'sounds' | 'reactions',
): Promise<MascotBatchResult> {
  let meta = await readMeta();
  const rejected: string[] = [];
  let added = 0;
  const limit = kind === 'sounds' ? MASCOT_MAX_SOUNDS : MASCOT_MAX_REACTIONS;
  for (const file of files) {
    const prepared = await preparePick(file, kind === 'sounds' ? 'audio' : 'image');
    if ('error' in prepared) {
      rejected.push(`${cleanName(file.name, '檔案')}：${prepared.error}`);
      continue;
    }
    const appended = addMascotMetaItems(meta, kind, [prepared.meta], Date.now());
    if (!appended.added.length) {
      rejected.push(`${prepared.name}：最多 ${limit} 個${kind === 'sounds' ? '音效' : '點擊圖片'}`);
      continue;
    }
    try {
      await putBlob(prepared.meta.id, prepared.blob);
      meta = appended.meta;
      added += 1;
    } catch {
      rejected.push(`${prepared.name}：無法儲存檔案`);
    }
  }
  if (added) {
    try {
      await writeMeta(meta);
    } catch {
      return {
        state: await resolveState(await readMeta()),
        added: 0,
        rejected: [...rejected, '無法儲存吉祥物設定'],
      };
    }
  }
  return { state: await resolveState(meta), added, rejected };
}

export function addMascotSoundFiles(files: MascotPick[]): Promise<MascotBatchResult> {
  return addAssets(files, 'sounds');
}

export function addMascotReactionFiles(files: MascotPick[]): Promise<MascotBatchResult> {
  return addAssets(files, 'reactions');
}

export async function removeMascotFile(
  kind: 'image' | 'sounds' | 'reactions',
  id: string,
): Promise<MascotState> {
  const meta = await readMeta();
  const result = removeMascotMetaItem(meta, kind, id, Date.now());
  if (!result.removed) return resolveState(meta);
  try {
    await writeMeta(result.meta);
  } catch {
    // Keep the in-memory removal even if persistence failed.
  }
  await deleteBlob(id);
  const url = objectUrls.get(id);
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoked URLs.
    }
    objectUrls.delete(id);
  }
  return resolveState(result.meta);
}

export async function clearMascotFiles(): Promise<MascotState> {
  for (const url of objectUrls.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoked URLs.
    }
  }
  objectUrls.clear();
  await clearBlobs();
  try {
    await AsyncStorage.removeItem(MASCOT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup failure.
  }
  return emptyMascotState();
}

// Limits referenced in UI copy; kept exported from lib too, re-exported to keep
// bundlers from treating these constants as unused in the web implementation.
export const MASCOT_WEB_LIMITS = {
  imageMaxBytes: MASCOT_IMAGE_MAX_BYTES,
  audioMaxBytes: MASCOT_AUDIO_MAX_BYTES,
  maxSounds: MASCOT_MAX_SOUNDS,
  maxReactions: MASCOT_MAX_REACTIONS,
};
