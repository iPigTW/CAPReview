/**
 * Shared expo-audio mode for short sound effects.
 *
 * `interruptionMode: 'mixWithOthers'` is essential on Android: when unset,
 * expo-audio defaults to transient exclusive audio focus, which pauses music
 * playing in other apps (Spotify / YouTube Music) every time a sound plays.
 * Mixing mode requests no audio focus so the background music keeps playing.
 */
export const MIX_AUDIO_MODE = {
  playsInSilentMode: true,
  interruptionMode: 'mixWithOthers',
} as const;
