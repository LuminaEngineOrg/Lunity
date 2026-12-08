import type { SceneNodeData } from './types';

export interface SceneOptimizationReport {
  totalObjects: number;
  activeObjects: number;
  rawDrawCalls: number;
  batchedDrawCalls: number;
  savedDrawCalls: number;
  estimatedTriangles: number;
  culledAtDistance: number;
  lodDistribution: { lod0: number; lod1: number; lod2: number; culled: number };
  physicsBodies: number;
  recommendations: string[];
}

export interface BuildSceneEntry {
  relPath: string;
  enabled: boolean;
  additive: boolean;
}

function estimateNodeTriangles(node: SceneNodeData): number {
  if (node.luAsset?.meshData?.indices?.length) {
    return Math.floor(node.luAsset.meshData.indices.length / 3);
  }
  if (node.luAsset?.meshData?.positions?.length) {
    return Math.floor(node.luAsset.meshData.positions.length / 9);
  }
  switch (node.primitive) {
    case 'box':
      return 12;
    case 'plane':
      return 2;
    case 'sphere':
      return 960;
    case 'capsule':
      return 576;
    case 'cylinder':
      return 96;
    case 'cone':
      return 48;
    case 'torus':
      return 784;
    default:
      return 0;
  }
}

export function analyzeSceneRenderBudget(
  nodes: SceneNodeData[],
  previewDistance = 15
): SceneOptimizationReport {
  const active = nodes.filter((n) => n.active && n.visible);
  let rawDrawCalls = 0;
  let estimatedTriangles = 0;
  let culledAtDistance = 0;
  let physicsBodies = 0;
  const batchGroups = new Set<string>();
  let nonBatchedDraws = 0;
  const lodDistribution = { lod0: 0, lod1: 0, lod2: 0, culled: 0 };

  for (const n of active) {
    if (n.components.some((c) => c.enabled && c.type === 'RigidBody')) {
      physicsBodies += 1;
    }
    const tris = estimateNodeTriangles(n);
    if (tris === 0) continue;

    // Check CullHintComponent
    const cullCmp = n.components.find((c) => c.enabled && c.type === 'CullHintComponent');
    if (cullCmp && previewDistance > Number(cullCmp.props.maxDistance ?? 160)) {
      culledAtDistance += 1;
      lodDistribution.culled += 1;
      continue;
    }

    // Check LODComponent
    const lodCmp = n.components.find((c) => c.enabled && c.type === 'LODComponent');
    let triMultiplier = 1.0;
    if (lodCmp) {
      const d1 = Number(lodCmp.props.lod1Distance ?? 20);
      const d2 = Number(lodCmp.props.lod2Distance ?? 55);
      const cullD = Number(lodCmp.props.cullDistance ?? 140);
      if (previewDistance > cullD) {
        culledAtDistance += 1;
        lodDistribution.culled += 1;
        continue;
      } else if (previewDistance > d2) {
        triMultiplier = 0.25;
        lodDistribution.lod2 += 1;
      } else if (previewDistance > d1) {
        triMultiplier = 0.55;
        lodDistribution.lod1 += 1;
      } else {
        lodDistribution.lod0 += 1;
      }
    } else {
      lodDistribution.lod0 += 1;
    }

    rawDrawCalls += 1;
    estimatedTriangles += Math.max(2, Math.round(tris * triMultiplier));

    if (n.staticFlags.batching && !n.shader) {
      const batchKey = `${n.primitive ?? n.luAsset?.sourcePath ?? 'mesh'}|${n.material?.color ?? '#fff'}`;
      batchGroups.add(batchKey);
    } else {
      nonBatchedDraws += 1;
    }
  }

  const batchedDrawCalls = nonBatchedDraws + batchGroups.size;
  const savedDrawCalls = Math.max(0, rawDrawCalls - batchedDrawCalls);
  const recommendations: string[] = [];

  if (nonBatchedDraws > 12) {
    recommendations.push(
      `${nonBatchedDraws} unbatched meshes detected — enable Static Batching to merge them via InstanceBatcher.`
    );
  }
  if (estimatedTriangles > 25000 && lodDistribution.lod1 + lodDistribution.lod2 === 0) {
    recommendations.push(
      'High triangle budget without active LODs — attach LODComponent to heavy LuBench meshes.'
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('Render & physics budget looks healthy for 60+ FPS.');
  }

  return {
    totalObjects: nodes.length,
    activeObjects: active.length,
    rawDrawCalls,
    batchedDrawCalls,
    savedDrawCalls,
    estimatedTriangles,
    culledAtDistance,
    lodDistribution,
    physicsBodies,
    recommendations,
  };
}
