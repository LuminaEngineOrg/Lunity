import * as THREE from 'three';
import { evaluateColorGradient, evaluateScalarCurve } from '@lumina-engine/core';
import type { SceneNodeData } from './types';

export type VfxPresetId = 'fire' | 'smoke' | 'sparks' | 'trail' | 'magic';
export type EmitterShape = 'point' | 'sphere' | 'cone' | 'box';

export interface VfxCurvePoint {
  time: number; // 0..1
  value: number;
}

export interface VfxColorStop {
  time: number; // 0..1
  color: string;
}

export interface VfxEmitterConfig {
  name: string;
  preset: VfxPresetId;
  shape: EmitterShape;
  maxParticles: number;
  rate: number;
  lifetime: number;
  speed: number;
  gravity: number;
  sizeCurve: VfxCurvePoint[];
  colorGradient: VfxColorStop[];
}

export const VFX_PRESETS: Record<VfxPresetId, VfxEmitterConfig> = {
  fire: {
    name: 'Campfire VFX',
    preset: 'fire',
    shape: 'cone',
    maxParticles: 160,
    rate: 45,
    lifetime: 1.1,
    speed: 2.2,
    gravity: 0.6,
    sizeCurve: [
      { time: 0, value: 0.3 },
      { time: 0.35, value: 1.0 },
      { time: 1, value: 0.05 },
    ],
    colorGradient: [
      { time: 0, color: '#fff3a1' },
      { time: 0.45, color: '#f97316' },
      { time: 1, color: '#dc2626' },
    ],
  },
  smoke: {
    name: 'Exhaust Smoke',
    preset: 'smoke',
    shape: 'cone',
    maxParticles: 120,
    rate: 22,
    lifetime: 2.4,
    speed: 1.1,
    gravity: 0.25,
    sizeCurve: [
      { time: 0, value: 0.4 },
      { time: 0.6, value: 1.3 },
      { time: 1, value: 1.8 },
    ],
    colorGradient: [
      { time: 0, color: '#cbd5e1' },
      { time: 0.6, color: '#64748b' },
      { time: 1, color: '#1e293b' },
    ],
  },
  sparks: {
    name: 'Metal Sparks',
    preset: 'sparks',
    shape: 'sphere',
    maxParticles: 240,
    rate: 80,
    lifetime: 0.75,
    speed: 5.5,
    gravity: -9.8,
    sizeCurve: [
      { time: 0, value: 0.8 },
      { time: 1, value: 0.1 },
    ],
    colorGradient: [
      { time: 0, color: '#ffffff' },
      { time: 0.5, color: '#facc15' },
      { time: 1, color: '#ea580c' },
    ],
  },
  trail: {
    name: 'Turbo Trail',
    preset: 'trail',
    shape: 'point',
    maxParticles: 180,
    rate: 60,
    lifetime: 0.9,
    speed: 1.8,
    gravity: 0,
    sizeCurve: [
      { time: 0, value: 1.0 },
      { time: 1, value: 0.05 },
    ],
    colorGradient: [
      { time: 0, color: '#38bdf8' },
      { time: 0.5, color: '#3b82f6' },
      { time: 1, color: '#1d4ed8' },
    ],
  },
  magic: {
    name: 'Arcane Aura',
    preset: 'magic',
    shape: 'box',
    maxParticles: 150,
    rate: 38,
    lifetime: 1.6,
    speed: 1.4,
    gravity: 0.4,
    sizeCurve: [
      { time: 0, value: 0.15 },
      { time: 0.5, value: 1.1 },
      { time: 1, value: 0.1 },
    ],
    colorGradient: [
      { time: 0, color: '#3ddc97' },
      { time: 0.5, color: '#38bdf8' },
      { time: 1, color: '#a855f7' },
    ],
  },
};

export function sampleVfxSize(config: VfxEmitterConfig, normalizedAge: number): number {
  const keys = config.sizeCurve.map((p) => ({ t: p.time, value: p.value }));
  return evaluateScalarCurve(keys, normalizedAge, 1);
}

export function sampleVfxColorHex(config: VfxEmitterConfig, normalizedAge: number): string {
  const stops = config.colorGradient.map((s) => ({
    t: s.time,
    color: s.color,
    _color: new THREE.Color(s.color),
  }));
  const res = evaluateColorGradient(stops, normalizedAge);
  return `#${res.color.getHexString()}`;
}

export function buildVfxSceneNode(config: VfxEmitterConfig): SceneNodeData {
  const id = `node-vfx-${Date.now().toString(36)}`;
  return {
    id,
    name: config.name,
    parentId: null,
    active: true,
    visible: true,
    locked: false,
    tag: 'Untagged',
    layer: 0,
    staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
    transform: { position: [0, 1.0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    primitive: null,
    components: [
      {
        id: `cmp-vfx-${id}`,
        type: 'ParticleSystem',
        enabled: true,
        props: {
          preset: config.preset,
          shape: config.shape,
          maxParticles: config.maxParticles,
          rate: config.rate,
          colorStart: config.colorGradient[0]?.color ?? '#ff9a3c',
          colorEnd: config.colorGradient[config.colorGradient.length - 1]?.color ?? '#ff2e63',
        },
      },
    ],
  };
}
