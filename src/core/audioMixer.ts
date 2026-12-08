export interface AudioBusConfig {
  id: string;
  name: string;
  volume: number; // 0..1.5
  muted: boolean;
  solo: boolean;
}

export type AudioSnapshotId = 'gameplay' | 'pause' | 'underwater';

export type ProceduralSoundPreset =
  | 'laser'
  | 'explosion'
  | 'jump'
  | 'footstep'
  | 'engine'
  | 'ui-click';

export interface ProceduralSoundSpec {
  format: 'lusound';
  version: number;
  name: string;
  preset: ProceduralSoundPreset;
  waveform: OscillatorType;
  frequencyHz: number;
  endFrequencyHz: number;
  durationSec: number;
  volume: number;
}

export interface AudioMixerState {
  buses: AudioBusConfig[];
  activeSnapshot: AudioSnapshotId;
}

export function createDefaultAudioMixer(): AudioMixerState {
  return {
    activeSnapshot: 'gameplay',
    buses: [
      { id: 'master', name: 'Master', volume: 1.0, muted: false, solo: false },
      { id: 'music', name: 'Music', volume: 0.75, muted: false, solo: false },
      { id: 'sfx', name: 'SFX', volume: 0.95, muted: false, solo: false },
      { id: 'ui', name: 'UI', volume: 0.85, muted: false, solo: false },
    ],
  };
}

export function computeEffectiveBusGain(buses: AudioBusConfig[], busId: string): number {
  const master = buses.find((b) => b.id === 'master');
  const bus = buses.find((b) => b.id === busId);
  if (!bus) return 0;
  if (master?.muted || bus.muted) return 0;

  const anySolo = buses.some((b) => b.id !== 'master' && b.solo);
  if (anySolo && busId !== 'master' && !bus.solo) {
    return 0;
  }
  const masterGain = master ? master.volume : 1;
  return busId === 'master' ? masterGain : Math.round(masterGain * bus.volume * 1000) / 1000;
}

export function applyMixerSnapshot(
  state: AudioMixerState,
  snapshot: AudioSnapshotId
): AudioMixerState {
  const gains: Record<AudioSnapshotId, Record<string, number>> = {
    gameplay: { master: 1.0, music: 0.75, sfx: 0.95, ui: 0.85 },
    pause: { master: 0.9, music: 0.35, sfx: 0.25, ui: 1.0 },
    underwater: { master: 0.85, music: 0.45, sfx: 0.55, ui: 0.8 },
  };
  const map = gains[snapshot];
  return {
    activeSnapshot: snapshot,
    buses: state.buses.map((b) => ({
      ...b,
      volume: map[b.id] ?? b.volume,
    })),
  };
}

export const DEFAULT_SOUND_PRESETS: Record<ProceduralSoundPreset, ProceduralSoundSpec> = {
  laser: {
    format: 'lusound',
    version: 1,
    name: 'LaserPulse',
    preset: 'laser',
    waveform: 'sawtooth',
    frequencyHz: 920,
    endFrequencyHz: 180,
    durationSec: 0.22,
    volume: 0.35,
  },
  explosion: {
    format: 'lusound',
    version: 1,
    name: 'ImpactBoom',
    preset: 'explosion',
    waveform: 'triangle',
    frequencyHz: 140,
    endFrequencyHz: 32,
    durationSec: 0.55,
    volume: 0.5,
  },
  jump: {
    format: 'lusound',
    version: 1,
    name: 'HeroJump',
    preset: 'jump',
    waveform: 'sine',
    frequencyHz: 240,
    endFrequencyHz: 620,
    durationSec: 0.18,
    volume: 0.35,
  },
  footstep: {
    format: 'lusound',
    version: 1,
    name: 'Footstep',
    preset: 'footstep',
    waveform: 'triangle',
    frequencyHz: 130,
    endFrequencyHz: 65,
    durationSec: 0.08,
    volume: 0.3,
  },
  engine: {
    format: 'lusound',
    version: 1,
    name: 'EngineRev',
    preset: 'engine',
    waveform: 'sawtooth',
    frequencyHz: 85,
    endFrequencyHz: 210,
    durationSec: 0.45,
    volume: 0.28,
  },
  'ui-click': {
    format: 'lusound',
    version: 1,
    name: 'UIClick',
    preset: 'ui-click',
    waveform: 'sine',
    frequencyHz: 880,
    endFrequencyHz: 520,
    durationSec: 0.06,
    volume: 0.25,
  },
};

export function previewProceduralSound(spec: ProceduralSoundSpec): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.waveform;
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(Math.max(20, spec.frequencyHz), now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, spec.endFrequencyHz),
      now + Math.max(0.03, spec.durationSec)
    );
    gain.gain.setValueAtTime(Math.max(0.01, Math.min(1, spec.volume)), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.03, spec.durationSec));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + Math.max(0.04, spec.durationSec));
    setTimeout(() => void ctx.close(), Math.ceil(spec.durationSec * 1000) + 120);
    return true;
  } catch {
    return false;
  }
}
