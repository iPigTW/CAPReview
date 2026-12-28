/**
 * Web/default mascot pickers using native DOM file inputs.
 * Keeping this dependency-free avoids adding native picker modules, so the
 * feature also works on already-installed 1.5.1 APKs via OTA JS updates.
 */
import { inferMascotMime } from '@/lib/mascot';

import type { MascotPick } from './mascotStore.types';

function pickWebFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve([]);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (multiple) input.multiple = true;
    input.style.display = 'none';
    input.setAttribute('data-testid', 'mascot-file-input');
    document.body.appendChild(input);
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      try {
        input.remove();
      } catch {
        // Ignore detached input removal errors.
      }
      resolve(files);
    };
    input.addEventListener('change', () => finish(Array.from(input.files ?? [])));
    input.addEventListener('cancel', () => finish([]));
    input.click();
  });
}

function toPicks(files: File[]): MascotPick[] {
  return files.map((file) => ({
    name: file.name,
    mimeType: inferMascotMime(file.name, file.type),
    size: file.size,
    uri: '',
    blob: file,
  }));
}

export async function pickMascotImages(multiple: boolean): Promise<MascotPick[]> {
  return toPicks(await pickWebFiles('image/*', multiple));
}

export async function pickMascotAudioFiles(): Promise<MascotPick[]> {
  return toPicks(await pickWebFiles('audio/*', true));
}
