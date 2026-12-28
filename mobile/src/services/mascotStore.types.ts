import type { MascotState } from '@/lib/mascot';

export type MascotPick = {
  name: string;
  mimeType: string;
  size: number;
  uri: string;
  /** Web File/Blob when the picker provides it. */
  blob?: Blob;
};

export type MascotImageResult = {
  state: MascotState;
  error?: string;
};

export type MascotBatchResult = {
  state: MascotState;
  added: number;
  rejected: string[];
};
