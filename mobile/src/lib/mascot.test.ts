import { describe, expect, test } from 'bun:test';

import {
  DEFAULT_MASCOT_OVERLAY_PREFS,
  MASCOT_AUDIO_MAX_BYTES,
  MASCOT_IMAGE_MAX_BYTES,
  MASCOT_MAX_REACTIONS,
  MASCOT_MAX_SOUNDS,
  addMascotMetaItems,
  normalizeMascotOverlayPrefs,
  formatMascotBytes,
  inferMascotMime,
  isMascotAudioFile,
  isMascotImageFile,
  nextMascotIndex,
  normalizeMascotMeta,
  normalizeMascotState,
  removeMascotMetaItem,
  resolveMascotState,
  setMascotImageMeta,
  validateMascotFile,
  type MascotAssetMeta,
  type MascotMetaState,
} from './mascot';

function asset(id: string, overrides: Partial<MascotAssetMeta> = {}): MascotAssetMeta {
  return {
    id,
    name: `${id}.wav`,
    mimeType: 'audio/wav',
    size: 1234,
    createdAt: 100,
    ...overrides,
  };
}

const empty = (): MascotMetaState => ({ image: null, sounds: [], reactions: [], updatedAt: 0 });

describe('custom mascot helpers', () => {
  test('detects image/audio types by MIME or extension and validates size', () => {
    expect(inferMascotMime('Cat.PNG')).toBe('image/png');
    expect(inferMascotMime('sound.m4a')).toBe('audio/mp4');
    expect(inferMascotMime('x.bin', 'audio/mpeg')).toBe('audio/mpeg');
    expect(isMascotImageFile({ name: 'a.webp' })).toBe(true);
    expect(isMascotImageFile({ name: 'a.mp3', mimeType: 'audio/mpeg' })).toBe(false);
    expect(isMascotAudioFile({ name: 'a.ogg' })).toBe(true);
    expect(isMascotAudioFile({ name: 'a.wav', mimeType: 'application/octet-stream' })).toBe(true);
    expect(isMascotAudioFile({ name: 'a.png', mimeType: 'image/png' })).toBe(false);

    expect(validateMascotFile('image', { name: 'cat.png', mimeType: 'image/png', size: 10 })).toBeNull();
    expect(validateMascotFile('audio', { name: 'tap.wav', size: 10 })).toBeNull();
    expect(validateMascotFile('image', { name: 'note.txt', mimeType: 'text/plain', size: 10 })).toContain('圖片檔');
    expect(validateMascotFile('audio', { name: 'cat.png', mimeType: 'image/png', size: 10 })).toContain('音訊檔');
    expect(validateMascotFile('image', { name: '', size: 10 })).toBe('檔案缺少名稱');
    expect(validateMascotFile('image', { name: 'big.png', size: MASCOT_IMAGE_MAX_BYTES + 1 })).toContain('8 MB');
    expect(validateMascotFile('audio', { name: 'big.wav', size: MASCOT_AUDIO_MAX_BYTES + 1 })).toContain('15 MB');
    // Unknown size (0) is accepted for native pickers that omit it.
    expect(validateMascotFile('audio', { name: 'tap.wav', size: 0 })).toBeNull();

    expect(formatMascotBytes(0)).toBe('未知大小');
    expect(formatMascotBytes(512)).toBe('512 B');
    expect(formatMascotBytes(2048)).toBe('2.0 KB');
    expect(formatMascotBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  test('normalizes stored metadata and native state tolerantly', () => {
    const meta = normalizeMascotMeta({
      image: { id: 'img', name: ' 吉祥物.png ', mimeType: 'IMAGE/PNG', size: '200', createdAt: '5' },
      sounds: [
        asset('s1'),
        asset('s1'),
        { id: '', name: 'bad' },
        null,
        { ...asset('s2'), name: '  ' },
        asset('s3'),
      ],
      reactions: 'bad',
      updatedAt: 50,
    });
    expect(meta.image).toEqual({
      id: 'img',
      name: '吉祥物.png',
      mimeType: 'image/png',
      size: 200,
      createdAt: 5,
    });
    expect(meta.sounds.map((a) => a.id)).toEqual(['s1', 's3']);
    expect(meta.reactions).toEqual([]);
    expect(meta.updatedAt).toBe(50);
    expect(normalizeMascotMeta(null)).toEqual(empty());

    const state = normalizeMascotState({
      image: { ...asset('img', { name: 'a.png', mimeType: 'image/png' }), uri: 'file:///img.png' },
      sounds: [
        { ...asset('s1'), uri: 'file:///s1.wav' },
        { ...asset('s1'), uri: 'file:///dup.wav' },
        { ...asset('s2'), uri: '' },
      ],
      reactions: [{ ...asset('r1', { name: 'r.png', mimeType: 'image/png' }), uri: 'file:///r.png' }],
      updatedAt: 9,
    });
    expect(state.image?.uri).toBe('file:///img.png');
    expect(state.sounds.map((a) => a.id)).toEqual(['s1']);
    expect(state.reactions.map((a) => a.id)).toEqual(['r1']);
    expect(normalizeMascotState(null)).toEqual({ image: null, sounds: [], reactions: [], updatedAt: 0 });
  });

  test('resolves state URIs and drops assets missing a platform URI', () => {
    const meta: MascotMetaState = {
      image: asset('img', { name: 'a.png', mimeType: 'image/png' }),
      sounds: [asset('s1'), asset('missing')],
      reactions: [asset('r1', { name: 'r.png', mimeType: 'image/png' })],
      updatedAt: 100,
    };
    const state = resolveMascotState(meta, (a) => (a.id === 'missing' ? null : `blob:${a.id}`));
    expect(state.image?.uri).toBe('blob:img');
    expect(state.sounds.map((a) => a.id)).toEqual(['s1']);
    expect(state.reactions.map((a) => a.id)).toEqual(['r1']);
  });

  test('adds multiple sounds/reactions with max limits and supports image replace/remove', () => {
    const first = addMascotMetaItems(empty(), 'sounds', [asset('a'), asset('b'), asset('a')], 1000);
    expect(first.meta.sounds.map((a) => a.id)).toEqual(['a', 'b']);
    expect(first.added).toHaveLength(2);
    expect(first.overflow.map((a) => a.id)).toEqual(['a']);
    expect(first.meta.updatedAt).toBe(1000);

    const many = Array.from({ length: MASCOT_MAX_SOUNDS + 2 }, (_, i) => asset(`s${i}`));
    const capped = addMascotMetaItems(empty(), 'sounds', many, 1000);
    expect(capped.meta.sounds).toHaveLength(MASCOT_MAX_SOUNDS);
    expect(capped.overflow.map((a) => a.id)).toEqual(['s8', 's9']);
    expect(addMascotMetaItems(capped.meta, 'sounds', [asset('late')], 2000).overflow.map((a) => a.id)).toEqual(['late']);

    const reactions = Array.from({ length: MASCOT_MAX_REACTIONS }, (_, i) =>
      asset(`r${i}`, { name: `r${i}.png`, mimeType: 'image/png' }),
    );
    expect(addMascotMetaItems(empty(), 'reactions', reactions, 1000).meta.reactions).toHaveLength(MASCOT_MAX_REACTIONS);

    const withImage = setMascotImageMeta(empty(), asset('img', { name: 'cat.png' }), 500);
    expect(withImage.image?.id).toBe('img');
    const replaced = setMascotImageMeta(withImage, asset('img2', { name: 'dog.png' }), 600);
    expect(replaced.image?.id).toBe('img2');
    expect(replaced.updatedAt).toBe(600);
    const cleared = removeMascotMetaItem(replaced, 'image', 'img2', 700);
    expect(cleared.removed?.id).toBe('img2');
    expect(cleared.meta.image).toBeNull();
    expect(removeMascotMetaItem(cleared.meta, 'image', 'nope', 800).meta).toBe(cleared.meta);

    const removed = removeMascotMetaItem(first.meta, 'sounds', 'a', 900);
    expect(removed.removed?.id).toBe('a');
    expect(removed.meta.sounds.map((a) => a.id)).toEqual(['b']);
    expect(removeMascotMetaItem(removed.meta, 'sounds', 'missing', 999).meta).toBe(removed.meta);
  });

  test('cycles sequentially through sounds and reactions', () => {
    expect(nextMascotIndex(0, -1)).toBe(-1);
    expect(nextMascotIndex(3, -1)).toBe(0);
    expect(nextMascotIndex(3, 0)).toBe(1);
    expect(nextMascotIndex(3, 1)).toBe(2);
    expect(nextMascotIndex(3, 2)).toBe(0);
    expect(nextMascotIndex(1, 0)).toBe(0);
  });

  test('normalizes floating mascot visibility and drag position', () => {
    expect(normalizeMascotOverlayPrefs(null)).toEqual(DEFAULT_MASCOT_OVERLAY_PREFS);
    expect(normalizeMascotOverlayPrefs({ enabled: false, x: 0.25, y: 0.75 })).toEqual({
      enabled: false,
      x: 0.25,
      y: 0.75,
    });
    expect(normalizeMascotOverlayPrefs({ x: -2, y: 5 })).toEqual({ enabled: true, x: 0, y: 1 });
    expect(normalizeMascotOverlayPrefs({ enabled: true, x: 'bad', y: null })).toEqual(DEFAULT_MASCOT_OVERLAY_PREFS);
  });
});
