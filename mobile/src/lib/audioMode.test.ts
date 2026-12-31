import { describe, expect, test } from 'bun:test';

import { MIX_AUDIO_MODE } from './audioModeConfig';

describe('sound effect audio mode', () => {
  test('mixes with other apps instead of pausing background music', () => {
    expect(MIX_AUDIO_MODE).toEqual({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
  });
});
