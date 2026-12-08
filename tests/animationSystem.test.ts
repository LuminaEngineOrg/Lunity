import { describe, expect, it } from 'vitest';
import {
  collectTriggeredEvents,
  createDefaultAnimationClip,
  createDefaultAnimatorMachine,
  evaluateNextAnimatorState,
  evaluateTrackAtTime,
  sampleClipTransform,
} from '../src/core/animationSystem';

describe('animationSystem', () => {
  it('interpolates keyframes accurately and fires keyframe events across timestamps', () => {
    const clip = createDefaultAnimationClip();
    const rotTrack = clip.tracks.find((t) => t.property === 'rotation.y')!;
    expect(evaluateTrackAtTime(rotTrack, 1.0)).toBeCloseTo(180, 2);

    const sampled = sampleClipTransform(clip, 1.0, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    expect(sampled.position[1]).toBeCloseTo(1.85, 2);
    expect(sampled.rotation[1]).toBeCloseTo(180, 2);

    const events = collectTriggeredEvents(clip, 0.9, 1.05);
    expect(events.map((e) => e.eventName)).toContain('OnApexReached');
  });

  it('evaluates Animator State Machine transitions from float/bool/trigger parameters', () => {
    const machine = createDefaultAnimatorMachine();
    expect(evaluateNextAnimatorState(machine, 'Idle')).toBeNull();

    machine.parameters[0].value = 1.2; // speed > 0.5
    const tr = evaluateNextAnimatorState(machine, 'Idle');
    expect(tr?.nextState).toBe('Run');
    expect(tr?.crossFadeSec).toBe(0.2);
  });
});
