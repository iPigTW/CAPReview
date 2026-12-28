/**
 * Dynamic playback for uploaded mascot sounds. Players are cached per asset id
 * and recreated when the underlying blob/file URI changes.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import type { MascotAsset } from '@/lib/mascot';

type PlayerEntry = { uri: string; player: AudioPlayer };

const players = new Map<string, PlayerEntry>();
let audioModeConfigured = false;

function ensureAudioMode(): void {
  if (audioModeConfigured) return;
  audioModeConfigured = true;
  void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
}

function releasePlayer(entry: PlayerEntry): void {
  try {
    const maybe = entry.player as unknown as { release?: () => void };
    maybe.release?.();
  } catch {
    // Releasing a player is best-effort.
  }
}

export function releaseMascotPlayer(id: string): void {
  const entry = players.get(id);
  if (!entry) return;
  releasePlayer(entry);
  players.delete(id);
}

/** Release cached players for sounds/reactions that no longer exist. */
export function pruneMascotPlayers(validIds: Iterable<string>): void {
  const keep = new Set(validIds);
  for (const id of Array.from(players.keys())) {
    if (!keep.has(id)) releaseMascotPlayer(id);
  }
}

export function playMascotSound(asset: Pick<MascotAsset, 'id' | 'uri'>): boolean {
  ensureAudioMode();
  let entry = players.get(asset.id);
  if (entry && entry.uri !== asset.uri) {
    releasePlayer(entry);
    players.delete(asset.id);
    entry = undefined;
  }
  if (!entry) {
    try {
      entry = { uri: asset.uri, player: createAudioPlayer({ uri: asset.uri }) };
      players.set(asset.id, entry);
    } catch {
      return false;
    }
  }
  const player = entry.player;
  const start = () => {
    try {
      player.play();
    } catch {
      // Playback is optional; UI feedback should still work without audio.
    }
  };
  try {
    const maybe = player.seekTo(0) as unknown;
    if (maybe && typeof (maybe as Promise<void>).then === 'function') {
      (maybe as Promise<void>).then(start, start);
    } else {
      start();
    }
  } catch {
    start();
  }
  return true;
}
