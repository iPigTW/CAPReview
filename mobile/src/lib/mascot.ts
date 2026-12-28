/**
 * Device-local custom mascot: one main image, multiple tap-triggered reaction
 * images and multiple tap-triggered audio clips. Pure logic lives here so
 * Bun tests cover validation, limits, normalization and cycling order.
 */

export const MASCOT_STORAGE_KEY = 'capreview.mascot.v1';
export const MASCOT_OVERLAY_KEY = 'capreview.mascot.overlay.v1';
export const MASCOT_MAX_SOUNDS = 8;
export const MASCOT_MAX_REACTIONS = 8;
export const MASCOT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const MASCOT_AUDIO_MAX_BYTES = 15 * 1024 * 1024;
export const MASCOT_NAME_MAX = 120;
export const MASCOT_OVERLAY_SCALE_MIN = 0.6;
export const MASCOT_OVERLAY_SCALE_MAX = 1.8;
export const MASCOT_OVERLAY_SCALE_STEP = 0.1;

export type MascotAssetMeta = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  /** True for cutout images with alpha so the UI can show the contour directly. */
  transparent?: boolean;
};

export type MascotAsset = MascotAssetMeta & {
  /** Local file URI (native) or blob URL created from IndexedDB (web). */
  uri: string;
};

export type MascotMetaState = {
  image: MascotAssetMeta | null;
  sounds: MascotAssetMeta[];
  reactions: MascotAssetMeta[];
  updatedAt: number;
};

export type MascotState = {
  image: MascotAsset | null;
  sounds: MascotAsset[];
  reactions: MascotAsset[];
  updatedAt: number;
};

/** File-like metadata used for validation and picker results. */
export type MascotFileInfo = {
  name?: unknown;
  mimeType?: unknown;
  size?: unknown;
};

/** Floating mascot position is stored as a 0..1 ratio of the available area. */
export type MascotOverlayPrefs = {
  enabled: boolean;
  x: number;
  y: number;
  /** Scale multiplier for the floating mascot (0.6–1.8, default 1). */
  scale: number;
};

export const DEFAULT_MASCOT_OVERLAY_PREFS: MascotOverlayPrefs = {
  enabled: true,
  x: 0.82,
  y: 0.64,
  scale: 1,
};

export function normalizeMascotScale(value: unknown): number {
  if (value === null || value === undefined || value === '') return DEFAULT_MASCOT_OVERLAY_PREFS.scale;
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_MASCOT_OVERLAY_PREFS.scale;
  return Math.round(Math.min(MASCOT_OVERLAY_SCALE_MAX, Math.max(MASCOT_OVERLAY_SCALE_MIN, n)) * 100) / 100;
}

function clampRatio(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function normalizeMascotOverlayPrefs(raw: unknown): MascotOverlayPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_MASCOT_OVERLAY_PREFS };
  }
  const o = raw as Record<string, unknown>;
  return {
    enabled: o.enabled !== false,
    x: clampRatio(o.x, DEFAULT_MASCOT_OVERLAY_PREFS.x),
    y: clampRatio(o.y, DEFAULT_MASCOT_OVERLAY_PREFS.y),
    scale: normalizeMascotScale(o.scale),
  };
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|heic|heif|avif)$/i;
const AUDIO_EXT_RE = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|weba)$/i;

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  weba: 'audio/webm',
};

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function fileNameOf(file: MascotFileInfo): string {
  return cleanText(file.name, MASCOT_NAME_MAX);
}

function sizeOf(file: MascotFileInfo): number {
  const n = Number(file.size);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function inferMascotMime(name: unknown, mimeType?: unknown): string {
  const mime = cleanText(mimeType, 80).toLowerCase();
  if (mime && mime !== 'application/octet-stream') return mime;
  const ext = /\.([a-z0-9]+)$/i.exec(String(name ?? ''))?.[1]?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? mime;
}

function asciiAt(bytes: Uint8Array, start: number, text: string): boolean {
  if (bytes.length < start + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[start + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function containsBytes(bytes: Uint8Array, needle: readonly number[], from = 0): boolean {
  if (!needle.length || bytes.length < needle.length) return false;
  for (let i = from; i <= bytes.length - needle.length; i += 1) {
    let ok = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (bytes[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/** Detect common image MIME types from file magic bytes (Android content picker fallback). */
export function detectImageMimeFromBytes(raw: Uint8Array | null | undefined): string {
  if (!raw || raw.length < 4) return '';
  if (raw.length >= 8 && containsBytes(raw, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)) {
    return 'image/png';
  }
  if (raw[0] === 0xff && raw[1] === 0xd8 && raw[2] === 0xff) return 'image/jpeg';
  if (raw.length >= 6 && (asciiAt(raw, 0, 'GIF87a') || asciiAt(raw, 0, 'GIF89a'))) return 'image/gif';
  if (raw.length >= 12 && asciiAt(raw, 0, 'RIFF') && asciiAt(raw, 8, 'WEBP')) return 'image/webp';
  if (raw[0] === 0x42 && raw[1] === 0x4d) return 'image/bmp';
  return '';
}

/**
 * Heuristic alpha/cutout detection using image headers:
 * PNG color type 4/6 or tRNS chunk, WebP VP8X/VP8L alpha flag, GIF transparent
 * color flag. Good enough to decide whether to render the contour directly
 * without needing native image-decoding modules.
 */
export function detectImageTransparency(
  raw: Uint8Array | null | undefined,
  mimeType = '',
  name = '',
): boolean {
  if (!raw || raw.length < 8) return false;
  const detected = detectImageMimeFromBytes(raw);
  const mime = detected || inferMascotMime(name, mimeType);
  if (mime === 'image/png') {
    if (raw[25] === 4 || raw[25] === 6) return true;
    if ([0, 2, 3].includes(raw[25] ?? -1)) return containsBytes(raw, [0x74, 0x52, 0x4e, 0x53], 8);
    return false;
  }
  if (mime === 'image/webp') {
    const chunk = String.fromCharCode(raw[12] ?? 0, raw[13] ?? 0, raw[14] ?? 0, raw[15] ?? 0);
    if (chunk === 'VP8X') return raw.length > 20 && ((raw[20] ?? 0) & 0x10) !== 0;
    if (chunk === 'VP8L') return raw.length > 24 && ((raw[24] ?? 0) & 0x10) !== 0;
    return false;
  }
  if (mime === 'image/gif') {
    for (let i = 0; i + 3 < raw.length; i += 1) {
      if (raw[i] === 0x21 && raw[i + 1] === 0xf9 && raw[i + 2] === 0x04) {
        return ((raw[i + 3] ?? 0) & 0x01) !== 0;
      }
    }
    return false;
  }
  return false;
}

export function isMascotImageFile(file: MascotFileInfo): boolean {
  const mime = inferMascotMime(file.name, file.mimeType);
  return mime.startsWith('image/') || IMAGE_EXT_RE.test(fileNameOf(file));
}

export function isMascotAudioFile(file: MascotFileInfo): boolean {
  const mime = inferMascotMime(file.name, file.mimeType);
  return mime.startsWith('audio/') || AUDIO_EXT_RE.test(fileNameOf(file));
}

/** Friendly validation error for one selected mascot file, or null when valid. */
export function validateMascotFile(
  kind: 'image' | 'audio',
  file: MascotFileInfo,
): string | null {
  const name = fileNameOf(file);
  if (!name) return '檔案缺少名稱';
  const size = sizeOf(file);
  if (kind === 'image') {
    if (!isMascotImageFile(file)) return '請上傳圖片檔（PNG、JPG、GIF、WebP 等）';
    if (size > MASCOT_IMAGE_MAX_BYTES) return `圖片檔不可超過 ${Math.floor(MASCOT_IMAGE_MAX_BYTES / 1024 / 1024)} MB`;
    return null;
  }
  if (!isMascotAudioFile(file)) return '請上傳音訊檔（MP3、WAV、M4A、OGG 等）';
  if (size > MASCOT_AUDIO_MAX_BYTES) return `音訊檔不可超過 ${Math.floor(MASCOT_AUDIO_MAX_BYTES / 1024 / 1024)} MB`;
  return null;
}

export function formatMascotBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function cleanAssetBase(raw: unknown): MascotAssetMeta | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = cleanText(o.id, 80);
  const name = cleanText(o.name, MASCOT_NAME_MAX);
  if (!id || !name) return null;
  const sizeRaw = Number(o.size);
  const createdRaw = Number(o.createdAt);
  return {
    id,
    name,
    mimeType: cleanText(o.mimeType, 80).toLowerCase(),
    size: Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.floor(sizeRaw) : 0,
    createdAt: Number.isFinite(createdRaw) && createdRaw > 0 ? Math.floor(createdRaw) : 1,
    ...(o.transparent === true ? { transparent: true } : {}),
  };
}

function dedupeAssets(raw: unknown, limit: number): MascotAssetMeta[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MascotAssetMeta[] = [];
  for (const item of raw) {
    if (out.length >= limit) break;
    const base = cleanAssetBase(item);
    if (!base || seen.has(base.id)) continue;
    seen.add(base.id);
    out.push(base);
  }
  return out;
}

/** Tolerantly parse stored metadata (without platform URIs). */
export function normalizeMascotMeta(raw: unknown): MascotMetaState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { image: null, sounds: [], reactions: [], updatedAt: 0 };
  }
  const o = raw as Record<string, unknown>;
  const updatedRaw = Number(o.updatedAt);
  return {
    image: cleanAssetBase(o.image),
    sounds: dedupeAssets(o.sounds, MASCOT_MAX_SOUNDS),
    reactions: dedupeAssets(o.reactions, MASCOT_MAX_REACTIONS),
    updatedAt: Number.isFinite(updatedRaw) && updatedRaw > 0 ? Math.floor(updatedRaw) : 0,
  };
}

/** Tolerantly parse a stored native state (assets include a persistent URI). */
export function normalizeMascotState(raw: unknown): MascotState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { image: null, sounds: [], reactions: [], updatedAt: 0 };
  }
  const o = raw as Record<string, unknown>;
  const withUri = (item: unknown): MascotAsset | null => {
    const base = cleanAssetBase(item);
    if (!base) return null;
    const uri = typeof (item as Record<string, unknown>).uri === 'string'
      ? String((item as Record<string, unknown>).uri)
      : '';
    return uri ? { ...base, uri } : null;
  };
  const many = (value: unknown, limit: number): MascotAsset[] => {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const out: MascotAsset[] = [];
    for (const item of value) {
      if (out.length >= limit) break;
      const asset = withUri(item);
      if (!asset || seen.has(asset.id)) continue;
      seen.add(asset.id);
      out.push(asset);
    }
    return out;
  };
  const updatedRaw = Number(o.updatedAt);
  return {
    image: withUri(o.image),
    sounds: many(o.sounds, MASCOT_MAX_SOUNDS),
    reactions: many(o.reactions, MASCOT_MAX_REACTIONS),
    updatedAt: Number.isFinite(updatedRaw) && updatedRaw > 0 ? Math.floor(updatedRaw) : 0,
  };
}

/** Resolve stored metadata into renderable assets using platform URIs. */
export function resolveMascotState(
  meta: MascotMetaState,
  uriFor: (asset: MascotAssetMeta) => string | null,
): MascotState {
  const resolve = (base: MascotAssetMeta | null): MascotAsset | null => {
    if (!base) return null;
    const uri = uriFor(base);
    return uri ? { ...base, uri } : null;
  };
  const sounds: MascotAsset[] = [];
  for (const item of meta.sounds) {
    const asset = resolve(item);
    if (asset) sounds.push(asset);
  }
  const reactions: MascotAsset[] = [];
  for (const item of meta.reactions) {
    const asset = resolve(item);
    if (asset) reactions.push(asset);
  }
  return { image: resolve(meta.image), sounds, reactions, updatedAt: meta.updatedAt };
}

export function emptyMascotState(): MascotState {
  return { image: null, sounds: [], reactions: [], updatedAt: 0 };
}

export type MascotAssetKind = 'sounds' | 'reactions';

/** Append valid metadata items up to the per-kind limit. */
export function addMascotMetaItems(
  meta: MascotMetaState,
  kind: MascotAssetKind,
  items: readonly MascotAssetMeta[],
  now: number,
): { meta: MascotMetaState; added: MascotAssetMeta[]; overflow: MascotAssetMeta[] } {
  const limit = kind === 'sounds' ? MASCOT_MAX_SOUNDS : MASCOT_MAX_REACTIONS;
  const existing = meta[kind];
  const added: MascotAssetMeta[] = [];
  const overflow: MascotAssetMeta[] = [];
  const seen = new Set(existing.map((a) => a.id));
  for (const item of items) {
    if (existing.length + added.length >= limit || seen.has(item.id)) {
      overflow.push(item);
      continue;
    }
    seen.add(item.id);
    added.push(item);
  }
  if (!added.length) return { meta, added, overflow };
  const next: MascotMetaState = {
    ...meta,
    [kind]: [...existing, ...added],
    updatedAt: Math.max(now, meta.updatedAt + 1),
  };
  return { meta: next, added, overflow };
}

/** Replace (or remove when null) the main mascot image. */
export function setMascotImageMeta(
  meta: MascotMetaState,
  image: MascotAssetMeta | null,
  now: number,
): MascotMetaState {
  return { ...meta, image, updatedAt: Math.max(now, meta.updatedAt + 1) };
}

/** Remove one sound/reaction or the main image by id. */
export function removeMascotMetaItem(
  meta: MascotMetaState,
  kind: 'image' | MascotAssetKind,
  id: string,
  now: number,
): { meta: MascotMetaState; removed: MascotAssetMeta | null } {
  if (kind === 'image') {
    if (!meta.image || meta.image.id !== id) return { meta, removed: null };
    return {
      meta: { ...meta, image: null, updatedAt: Math.max(now, meta.updatedAt + 1) },
      removed: meta.image,
    };
  }
  const found = meta[kind].find((a) => a.id === id) ?? null;
  if (!found) return { meta, removed: null };
  return {
    meta: {
      ...meta,
      [kind]: meta[kind].filter((a) => a.id !== id),
      updatedAt: Math.max(now, meta.updatedAt + 1),
    },
    removed: found,
  };
}

/** Sequential cycling used by tap playback and reaction display. */
export function nextMascotIndex(count: number, previous: number): number {
  if (!Number.isFinite(count) || count <= 0) return -1;
  const n = Math.floor(count);
  if (!Number.isFinite(previous) || previous < 0) return 0;
  return (Math.floor(previous) + 1) % n;
}
