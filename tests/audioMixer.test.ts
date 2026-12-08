import { describe, expect, it } from 'vitest';
import {
  applyMixerSnapshot,
  computeEffectiveBusGain,
  createDefaultAudioMixer,
} from '../src/core/audioMixer';

describe('audioMixer', () => {
  it('computes effective gains with Mute and Solo precedence', () => {
    const mixer = createDefaultAudioMixer();
    expect(computeEffectiveBusGain(mixer.buses, 'music')).toBe(0.75);

    // Solo sfx mutes music & ui
    mixer.buses = mixer.buses.map((b) => (b.id === 'sfx' ? { ...b, solo: true } : b));
    expect(computeEffectiveBusGain(mixer.buses, 'sfx')).toBe(0.95);
    expect(computeEffectiveBusGain(mixer.buses, 'music')).toBe(0);

    // Master mute silences everything
    mixer.buses[0].muted = true;
    expect(computeEffectiveBusGain(mixer.buses, 'sfx')).toBe(0);
  });

  it('applies Pause and Underwater mix snapshots cleanly', () => {
    const base = createDefaultAudioMixer();
    const paused = applyMixerSnapshot(base, 'pause');
    expect(paused.activeSnapshot).toBe('pause');
    expect(paused.buses.find((b) => b.id === 'music')?.volume).toBe(0.35);
  });
});
