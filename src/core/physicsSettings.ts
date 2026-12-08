import { DEFAULT_LAYERS } from './componentRegistry';
import type { SceneNodeData } from './types';

export type BroadphaseMode = 'spatial-hash' | 'octree';

export interface PhysicsProjectSettings {
  gravity: [number, number, number];
  fixedStepHz: 30 | 60 | 90 | 120;
  broadphase: BroadphaseMode;
  collisionMatrix: boolean[][];
  debugShowColliders: boolean;
  debugShowJoints: boolean;
  debugShowBroadphase: boolean;
}

export function createDefaultCollisionMatrix(layerCount = DEFAULT_LAYERS.length): boolean[][] {
  return Array.from({ length: layerCount }, () =>
    Array.from({ length: layerCount }, () => true)
  );
}

export function createDefaultPhysicsSettings(): PhysicsProjectSettings {
  return {
    gravity: [0, -9.81, 0],
    fixedStepHz: 60,
    broadphase: 'spatial-hash',
    collisionMatrix: createDefaultCollisionMatrix(),
    debugShowColliders: true,
    debugShowJoints: true,
    debugShowBroadphase: false,
  };
}

export function toggleCollisionPair(
  matrix: boolean[][],
  layerA: number,
  layerB: number
): boolean[][] {
  const next = matrix.map((row) => [...row]);
  if (
    layerA < 0 ||
    layerB < 0 ||
    layerA >= next.length ||
    layerB >= next.length
  ) {
    return next;
  }
  const nextVal = !next[layerA][layerB];
  next[layerA][layerB] = nextVal;
  next[layerB][layerA] = nextVal;
  return next;
}

export function canLayersCollide(matrix: boolean[][], layerA: number, layerB: number): boolean {
  return Boolean(matrix[layerA]?.[layerB]);
}

/**
 * Convert a row of the Layer Collision Matrix into a 32-bit LuminaEngine `collisionMask`.
 */
export function layerRowToBitmask(matrix: boolean[][], layerIndex: number): number {
  const row = matrix[layerIndex];
  if (!row) return 0xffffffff >>> 0;
  let mask = 0;
  for (let i = 0; i < row.length; i++) {
    if (row[i]) {
      mask |= 1 << i;
    }
  }
  return mask >>> 0;
}

export function computeAutoFitColliderProps(
  node: SceneNodeData,
  colliderType: 'BoxCollider' | 'SphereCollider' | 'CapsuleCollider'
): Record<string, unknown> {
  const [sx, sy, sz] = node.transform.scale.map((v) => Math.max(0.1, Math.abs(v)));
  if (colliderType === 'SphereCollider') {
    return {
      radius: Math.round((Math.max(sx, sy, sz) / 2) * 100) / 100,
      offset: [0, 0, 0],
      isTrigger: false,
    };
  }
  if (colliderType === 'CapsuleCollider') {
    const r = Math.round((Math.max(sx, sz) / 2) * 100) / 100;
    const h = Math.round(Math.max(sy, r * 2 + 0.1) * 100) / 100;
    return {
      radius: r,
      height: h,
      stepHeight: 0.35,
      isTrigger: false,
    };
  }
  return {
    size: [
      Math.round(sx * 100) / 100,
      Math.round(sy * 100) / 100,
      Math.round(sz * 100) / 100,
    ],
    offset: [0, 0, 0],
    isTrigger: false,
  };
}

