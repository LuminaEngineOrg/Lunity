export type KeyframeEasing = 'linear' | 'easeInOut' | 'step';

export interface AnimationKeyframe {
  id: string;
  time: number;
  value: number;
  easing: KeyframeEasing;
}

export interface AnimationTrack {
  id: string;
  property:
    | 'position.x'
    | 'position.y'
    | 'position.z'
    | 'rotation.x'
    | 'rotation.y'
    | 'rotation.z'
    | 'scale.x'
    | 'scale.y'
    | 'scale.z';
  keyframes: AnimationKeyframe[];
}

export interface AnimationEventMarker {
  id: string;
  time: number;
  eventName: string;
  payload?: string;
}

export interface AnimationClipDoc {
  format: 'luanim';
  version: number;
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  tracks: AnimationTrack[];
  events: AnimationEventMarker[];
}

export interface AnimatorParameter {
  name: string;
  type: 'float' | 'bool' | 'trigger';
  value: number | boolean;
}

export interface AnimatorTransition {
  id: string;
  from: string;
  to: string;
  parameter: string;
  operator: '>' | '<' | '==' | 'trigger';
  threshold: number | boolean;
  crossFadeSec: number;
}

export interface AnimatorStateNode {
  id: string;
  name: string;
  clipId: string;
  x: number;
  y: number;
  speed: number;
}

export interface AnimatorMachineDoc {
  defaultState: string;
  parameters: AnimatorParameter[];
  states: AnimatorStateNode[];
  transitions: AnimatorTransition[];
}

export function createDefaultAnimationClip(): AnimationClipDoc {
  return {
    format: 'luanim',
    version: 1,
    id: 'clip-float-spin',
    name: 'FloatAndSpin',
    duration: 2.0,
    loop: true,
    tracks: [
      {
        id: 'tr-pos-y',
        property: 'position.y',
        keyframes: [
          { id: 'kf-1', time: 0, value: 0.75, easing: 'easeInOut' },
          { id: 'kf-2', time: 1.0, value: 1.85, easing: 'easeInOut' },
          { id: 'kf-3', time: 2.0, value: 0.75, easing: 'easeInOut' },
        ],
      },
      {
        id: 'tr-rot-y',
        property: 'rotation.y',
        keyframes: [
          { id: 'kf-4', time: 0, value: 0, easing: 'linear' },
          { id: 'kf-5', time: 2.0, value: 360, easing: 'linear' },
        ],
      },
    ],
    events: [
      { id: 'ev-1', time: 1.0, eventName: 'OnApexReached', payload: 'spark' },
    ],
  };
}

export function createDefaultAnimatorMachine(): AnimatorMachineDoc {
  return {
    defaultState: 'Idle',
    parameters: [
      { name: 'speed', type: 'float', value: 0 },
      { name: 'isGrounded', type: 'bool', value: true },
      { name: 'jump', type: 'trigger', value: false },
    ],
    states: [
      { id: 'st-idle', name: 'Idle', clipId: 'clip-float-spin', x: 60, y: 90, speed: 1 },
      { id: 'st-run', name: 'Run', clipId: 'clip-float-spin', x: 260, y: 90, speed: 1.6 },
      { id: 'st-jump', name: 'Jump', clipId: 'clip-float-spin', x: 160, y: 210, speed: 1.2 },
    ],
    transitions: [
      {
        id: 't-idle-run',
        from: 'Idle',
        to: 'Run',
        parameter: 'speed',
        operator: '>',
        threshold: 0.5,
        crossFadeSec: 0.2,
      },
      {
        id: 't-run-idle',
        from: 'Run',
        to: 'Idle',
        parameter: 'speed',
        operator: '<',
        threshold: 0.2,
        crossFadeSec: 0.25,
      },
      {
        id: 't-any-jump',
        from: 'Idle',
        to: 'Jump',
        parameter: 'jump',
        operator: 'trigger',
        threshold: true,
        crossFadeSec: 0.1,
      },
      {
        id: 't-jump-idle',
        from: 'Jump',
        to: 'Idle',
        parameter: 'isGrounded',
        operator: '==',
        threshold: true,
        crossFadeSec: 0.18,
      },
    ],
  };
}

export function evaluateTrackAtTime(track: AnimationTrack, time: number): number | null {
  if (track.keyframes.length === 0) return null;
  const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return sorted[0].value;
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      if (a.easing === 'step') return a.value;
      const span = Math.max(0.0001, b.time - a.time);
      let t = (time - a.time) / span;
      if (a.easing === 'easeInOut') {
        t = t * t * (3 - 2 * t);
      }
      return a.value + (b.value - a.value) * t;
    }
  }
  return sorted[sorted.length - 1].value;
}

export function sampleClipTransform(
  clip: AnimationClipDoc,
  time: number,
  base: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  }
): {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
} {
  const out = {
    position: [...base.position] as [number, number, number],
    rotation: [...base.rotation] as [number, number, number],
    scale: [...base.scale] as [number, number, number],
  };

  for (const track of clip.tracks) {
    const val = evaluateTrackAtTime(track, time);
    if (val === null) continue;
    const [prop, axis] = track.property.split('.') as [
      'position' | 'rotation' | 'scale',
      'x' | 'y' | 'z',
    ];
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    out[prop][idx] = Math.round(val * 1000) / 1000;
  }
  return out;
}

export function collectTriggeredEvents(
  clip: AnimationClipDoc,
  prevTime: number,
  nextTime: number
): AnimationEventMarker[] {
  return clip.events.filter((ev) => ev.time > prevTime && ev.time <= nextTime);
}

export function evaluateNextAnimatorState(
  machine: AnimatorMachineDoc,
  currentState: string
): { nextState: string; crossFadeSec: number } | null {
  const paramMap = new Map(machine.parameters.map((p) => [p.name, p.value]));
  for (const tr of machine.transitions) {
    if (tr.from !== currentState) continue;
    const val = paramMap.get(tr.parameter);
    if (val === undefined) continue;

    let matched = false;
    if (tr.operator === '>' && typeof val === 'number' && typeof tr.threshold === 'number') {
      matched = val > tr.threshold;
    } else if (tr.operator === '<' && typeof val === 'number' && typeof tr.threshold === 'number') {
      matched = val < tr.threshold;
    } else if (tr.operator === '==') {
      matched = val === tr.threshold;
    } else if (tr.operator === 'trigger') {
      matched = Boolean(val);
    }

    if (matched) {
      return { nextState: tr.to, crossFadeSec: tr.crossFadeSec };
    }
  }
  return null;
}
