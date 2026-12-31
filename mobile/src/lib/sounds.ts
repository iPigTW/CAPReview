/**
 * Preloaded answer sound effects. Players are created once at app startup
 * (UIProvider) so the very first quiz answers already have audio ready, and
 * playback never depends on network access.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { ensureMixAudioMode } from './audioMode';

export type AnswerSound = 'correct' | 'wrong' | 'tap';

const SOURCES: Record<AnswerSound, number> = {
  // Duolingo-style original synthesized effects (tools/make_answer_sounds.py).
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  tap: require('../../assets/sounds/tap.wav'),
};

let players: Partial<Record<AnswerSound, AudioPlayer>> | null = null;

export function initAnswerSounds(): void {
  // Mix with other audio so answer effects never pause the user's music.
  void ensureMixAudioMode();
  if (players) return;
  const next: Partial<Record<AnswerSound, AudioPlayer>> = {};
  for (const kind of Object.keys(SOURCES) as AnswerSound[]) {
    try {
      next[kind] = createAudioPlayer(SOURCES[kind]);
    } catch {
      // Audio is optional; answering must still work on devices without audio support.
    }
  }
  players = next;
}

function startPlayer(player: AudioPlayer): void {
  const play = () => {
    try {
      player.play();
    } catch {
      // Ignore playback failures (e.g. muted device or browser autoplay policy).
    }
  };
  try {
    // Rewind to the beginning for repeat answers. If the player is still loading
    // seekTo may reject / throw — always fall through and attempt play anyway.
    const maybe = player.seekTo(0) as unknown;
    if (maybe && typeof (maybe as Promise<void>).then === 'function') {
      (maybe as Promise<void>).then(play, play);
    } else {
      play();
    }
  } catch {
    play();
  }
}

export function playAnswerSound(kind: AnswerSound): void {
  initAnswerSounds();
  const player = players?.[kind];
  if (player) startPlayer(player);
}
