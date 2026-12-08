import { describe, expect, it } from 'vitest';
import {
  canLayersCollide,
  computeAutoFitColliderProps,
  createDefaultCollisionMatrix,
  layerRowToBitmask,
  toggleCollisionPair,
} from '../src/core/physicsSettings';
import { buildTemplateScene } from '../src/core/projectFs';

describe('physicsSettings', () => {
  it('toggles Layer Collision Matrix symmetrically and produces valid bitmasks', () => {
    let matrix = createDefaultCollisionMatrix(8);
    expect(canLayersCollide(matrix, 1, 2)).toBe(true);
    expect(layerRowToBitmask(matrix, 1)).toBe(0b11111111);

    matrix = toggleCollisionPair(matrix, 1, 2);
    expect(canLayersCollide(matrix, 1, 2)).toBe(false);
    expect(canLayersCollide(matrix, 2, 1)).toBe(false);
    expect(layerRowToBitmask(matrix, 1) & (1 << 2)).toBe(0);
    expect(layerRowToBitmask(matrix, 2) & (1 << 1)).toBe(0);
  });

  it('auto-fits Box, Sphere, and Capsule colliders to GameObject scale', () => {
    const doc = buildTemplateScene('physics-sandbox', 'FitTest');
    const chassis = doc.nodes.find((n) => n.name === 'Vehicle Chassis')!;
    const box = computeAutoFitColliderProps(chassis, 'BoxCollider');
    expect(box.size).toEqual([2, 0.7, 4.2]);

    const sphere = computeAutoFitColliderProps(chassis, 'SphereCollider');
    expect(sphere.radius).toBe(2.1);

    const cap = computeAutoFitColliderProps(chassis, 'CapsuleCollider');
    expect(cap.radius).toBe(2.1);
  });
});

