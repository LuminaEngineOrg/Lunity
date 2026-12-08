import type { LuAssetMeshData, SceneNodeData } from './types';

export type TerrainBrushMode = 'raise' | 'lower' | 'smooth' | 'flatten';

export interface TerrainConfig {
  name: string;
  width: number;
  depth: number;
  segments: number;
  heights: number[]; // (segments + 1) * (segments + 1)
  color: string;
}

function hash2d(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2d(ix, iz, seed);
  const b = hash2d(ix + 1, iz, seed);
  const c = hash2d(ix, iz + 1, seed);
  const d = hash2d(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function generateProceduralHeights(
  segments: number,
  amplitude = 3.5,
  frequency = 0.14,
  seed = 42
): number[] {
  const cols = segments + 1;
  const heights = new Array<number>(cols * cols).fill(0);
  for (let gz = 0; gz < cols; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const h1 = smoothNoise(gx * frequency, gz * frequency, seed);
      const h2 = smoothNoise(gx * frequency * 2.2, gz * frequency * 2.2, seed + 17) * 0.45;
      heights[gz * cols + gx] = Math.round(((h1 + h2 - 0.55) * amplitude) * 1000) / 1000;
    }
  }
  return heights;
}

export function sculptHeightfield(
  heights: number[],
  segments: number,
  normX: number, // 0..1
  normZ: number, // 0..1
  brushRadiusCells: number,
  strength: number,
  mode: TerrainBrushMode
): number[] {
  const cols = segments + 1;
  const next = [...heights];
  const cx = normX * segments;
  const cz = normZ * segments;
  const centerIdx =
    Math.max(0, Math.min(segments, Math.round(cz))) * cols +
    Math.max(0, Math.min(segments, Math.round(cx)));
  const flattenTarget = heights[centerIdx] ?? 0;

  for (let gz = 0; gz < cols; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const dist = Math.hypot(gx - cx, gz - cz);
      if (dist > brushRadiusCells) continue;
      const falloff = Math.cos((dist / Math.max(0.01, brushRadiusCells)) * (Math.PI / 2));
      const idx = gz * cols + gx;
      if (mode === 'raise') {
        next[idx] = heights[idx] + strength * falloff;
      } else if (mode === 'lower') {
        next[idx] = heights[idx] - strength * falloff;
      } else if (mode === 'flatten') {
        next[idx] = heights[idx] + (flattenTarget - heights[idx]) * Math.min(1, falloff * 0.6);
      } else if (mode === 'smooth') {
        let sum = 0;
        let cnt = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx >= 0 && nx < cols && nz >= 0 && nz < cols) {
              sum += heights[nz * cols + nx];
              cnt += 1;
            }
          }
        }
        const avg = cnt > 0 ? sum / cnt : heights[idx];
        next[idx] = heights[idx] + (avg - heights[idx]) * Math.min(1, falloff * 0.75);
      }
    }
  }
  return next;
}

export function buildTerrainMeshData(config: TerrainConfig): LuAssetMeshData {
  const cols = config.segments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let gz = 0; gz < cols; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const u = gx / config.segments;
      const v = gz / config.segments;
      const x = (u - 0.5) * config.width;
      const z = (v - 0.5) * config.depth;
      const y = config.heights[gz * cols + gx] ?? 0;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let gz = 0; gz < config.segments; gz++) {
    for (let gx = 0; gx < config.segments; gx++) {
      const a = gz * cols + gx;
      const b = a + 1;
      const c = (gz + 1) * cols + gx;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  return { positions, uvs, indices };
}

export function buildTerrainSceneNode(config: TerrainConfig): SceneNodeData {
  const meshData = buildTerrainMeshData(config);
  const id = `node-terrain-${Date.now().toString(36)}`;
  return {
    id,
    name: config.name || 'Terrain',
    parentId: null,
    active: true,
    visible: true,
    locked: false,
    tag: 'Ground',
    layer: 3,
    staticFlags: { batching: true, lod: true, navigation: true, occlusion: true },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    primitive: null,
    luAsset: {
      sourcePath: `Assets/Terrain/${config.name}.luterrain.json`,
      assetId: id,
      meshData,
    },
    material: {
      color: config.color,
      roughness: 0.88,
      metalness: 0.04,
      emissive: '#000000',
      emissiveIntensity: 0,
      wireframe: false,
    },
    components: [
      {
        id: `cmp-hf-${id}`,
        type: 'MeshCollider',
        enabled: true,
        props: { convex: false, isTrigger: false, width: config.width, depth: config.depth },
      },
    ],
  };
}

/**
 * Generate a 3D spline road / racetrack ribbon mesh (for Level Design & Racing tracks).
 */
export function buildSplineRoadNode(
  points: Array<[number, number, number]>,
  roadWidth = 5.5,
  closed = true
): SceneNodeData {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = points.length;
  const totalRings = closed ? n + 1 : n;

  for (let i = 0; i < totalRings; i++) {
    const cur = points[i % n];
    const next = points[(i + 1) % n];
    const prev = points[(i - 1 + n) % n];
    const tx = next[0] - prev[0];
    const tz = next[2] - prev[2];
    const len = Math.hypot(tx, tz) || 1;
    // Perpendicular right vector in XZ plane
    const rx = -tz / len;
    const rz = tx / len;
    const hw = roadWidth * 0.5;

    positions.push(cur[0] - rx * hw, cur[1] + 0.06, cur[2] - rz * hw);
    positions.push(cur[0] + rx * hw, cur[1] + 0.06, cur[2] + rz * hw);
    const vCoord = i / Math.max(1, totalRings - 1);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < totalRings - 1) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const id = `node-spline-${Date.now().toString(36)}`;
  return {
    id,
    name: closed ? 'Spline RaceTrack' : 'Spline Road',
    parentId: null,
    active: true,
    visible: true,
    locked: false,
    tag: 'Environment',
    layer: 3,
    staticFlags: { batching: true, lod: false, navigation: true, occlusion: false },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    primitive: null,
    luAsset: {
      sourcePath: 'Assets/LevelDesign/SplineTrack.luasset.json',
      assetId: id,
      meshData: { positions, uvs, indices },
    },
    material: {
      color: '#334155',
      roughness: 0.78,
      metalness: 0.1,
      emissive: '#000000',
      emissiveIntensity: 0,
      wireframe: false,
    },
    components: [
      {
        id: `cmp-spline-col-${id}`,
        type: 'MeshCollider',
        enabled: true,
        props: { convex: false, isTrigger: false },
      },
    ],
  };
}

export function scatterFoliageNodes(
  count: number,
  areaRadius: number,
  seed = 7
): SceneNodeData[] {
  const nodes: SceneNodeData[] = [];
  const stamp = Date.now().toString(36);
  for (let i = 0; i < count; i++) {
    const r1 = hash2d(i * 1.7, seed, 11);
    const r2 = hash2d(seed, i * 2.3, 29);
    const x = (r1 - 0.5) * 2 * areaRadius;
    const z = (r2 - 0.5) * 2 * areaRadius;
    const scaleY = 1.4 + hash2d(i, i, 53) * 1.8;
    nodes.push({
      id: `node-foliage-${stamp}-${i}`,
      name: `PineTree_${i + 1}`,
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: 'Environment',
      layer: 3,
      staticFlags: { batching: true, lod: true, navigation: false, occlusion: false },
      transform: {
        position: [Math.round(x * 100) / 100, Math.round((scaleY / 2) * 100) / 100, Math.round(z * 100) / 100],
        rotation: [0, Math.round(r1 * 360), 0],
        scale: [0.9, Math.round(scaleY * 100) / 100, 0.9],
      },
      primitive: 'cone',
      material: {
        color: '#15803d',
        roughness: 0.85,
        metalness: 0.02,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
      components: [],
    });
  }
  return nodes;
}
