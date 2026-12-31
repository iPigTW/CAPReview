import { setAudioModeAsync } from 'expo-audio';

import { MIX_AUDIO_MODE } from './audioModeConfig';

let modePromise: Promise<void> | null = null;

/**
 * Configure expo-audio once for sound effects that mix with other apps'
 * music. Safe to call repeatedly; failures are swallowed and retried later.
 */
export function ensureMixAudioMode(): Promise<void> {
  if (!modePromise) {
    modePromise = Promise.resolve()
      .then(() => setAudioModeAsync(MIX_AUDIO_MODE))
      .catch(() => {
        modePromise = null;
      });
  }
  return modePromise;
}
