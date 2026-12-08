export type ViewportTool = 'hand' | 'move' | 'rotate' | 'scale';
export type TransformSpace = 'local' | 'world';
export type PivotMode = 'pivot' | 'center';
export type ShadingMode = 'shaded' | 'wireframe' | 'shaded-wireframe' | 'albedo' | 'normals';
export type CameraProjection = 'perspective' | 'orthographic';
export type OrientationPreset = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | 'iso';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function snapScalar(value: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  return Math.round(value / step) * step;
}

export function snapVec3(v: [number, number, number], step: number): [number, number, number] {
  return [snapScalar(v[0], step), snapScalar(v[1], step), snapScalar(v[2], step)];
}

export function roundEditorValue(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function roundVec3(v: [number, number, number], decimals = 3): [number, number, number] {
  return [
    roundEditorValue(v[0], decimals),
    roundEditorValue(v[1], decimals),
    roundEditorValue(v[2], decimals),
  ];
}

export function degToRadTuple(deg: [number, number, number]): [number, number, number] {
  return [deg[0] * DEG2RAD, deg[1] * DEG2RAD, deg[2] * DEG2RAD];
}

export function radToDegTuple(rad: [number, number, number]): [number, number, number] {
  return [
    roundEditorValue(rad[0] * RAD2DEG, 2),
    roundEditorValue(rad[1] * RAD2DEG, 2),
    roundEditorValue(rad[2] * RAD2DEG, 2),
  ];
}

export function computeFocusDistance(boundingRadius: number, fovDegrees = 60): number {
  const safeRadius = Math.max(0.5, boundingRadius);
  const halfFov = ((fovDegrees * DEG2RAD) / 2);
  const dist = (safeRadius / Math.sin(Math.max(0.1, halfFov))) * 1.45;
  return Math.max(2.2, Math.min(250, dist));
}

export function getOrientationVector(preset: OrientationPreset): [number, number, number] {
  switch (preset) {
    case 'top':
      return [0, 1, 0.001];
    case 'bottom':
      return [0, -1, 0.001];
    case 'front':
      return [0, 0, 1];
    case 'back':
      return [0, 0, -1];
    case 'right':
      return [1, 0, 0];
    case 'left':
      return [-1, 0, 0];
    case 'iso':
    default:
      return [0.58, 0.52, 0.63];
  }
}

export function findNearestVertex(
  target: Vec3,
  candidates: Vec3[],
  maxDistance = Infinity
): Vec3 | null {
  let best: Vec3 | null = null;
  let bestDistSq = maxDistance * maxDistance;
  for (const c of candidates) {
    const dx = c.x - target.x;
    const dy = c.y - target.y;
    const dz = c.z - target.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = c;
    }
  }
  return best;
}

