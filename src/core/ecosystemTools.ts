import { getComponentSchema } from './componentRegistry';
import type { CompiledScriptRecord } from './scriptRuntime';
import type { FsEntry, LunitySceneDocument } from './types';

export interface LunityPackageInfo {
  id: string;
  name: string;
  version: string;
  installed: boolean;
  description: string;
}

export interface LunityEditorPlugin {
  id: string;
  name: string;
  version: string;
  author: string;
  enabled: boolean;
  description: string;
}

export interface ProjectHealthIssue {
  id: string;
  severity: 'warn' | 'error';
  category: 'missing-script' | 'missing-asset' | 'missing-prefab' | 'camera' | 'transform';
  target: string;
  message: string;
}

export const OFFICIAL_PACKAGES: LunityPackageInfo[] = [
  {
    id: '@lumina-engine/core',
    name: 'LuminaEngine Core',
    version: '2.0.0',
    installed: true,
    description: 'ECS, Physics 2.0, AudioEngine, ParticleSystem, SceneSerializer, PostProcessing.',
  },
  {
    id: '@lubench/live-link',
    name: 'LuBench Live Link Bridge',
    version: '1.0.3',
    installed: true,
    description: 'Real-time WebSocket hot-sync for .luasset, .luprefab, .lushader & PBR maps.',
  },
  {
    id: '@lunity/terrain-splines',
    name: 'Terrain & Spline Level Kit',
    version: '0.20.0',
    installed: true,
    description: 'Heightfield sculpting, batched foliage scatter, and 3D spline road generator.',
  },
  {
    id: '@lunity/navmesh-ai',
    name: 'NavMesh AI & Visual Graph',
    version: '0.20.0',
    installed: true,
    description: 'Grid NavMesh baker, A* pathfinder, and Event Graph to TypeScript compiler.',
  },
];

export const DEFAULT_PLUGINS: LunityEditorPlugin[] = [
  {
    id: 'plugin-lubench-sync',
    name: 'LuBench Round-Trip Connector',
    version: '1.0.0',
    author: 'LuminaEngineOrg',
    enabled: true,
    description: 'Direct asset drag-and-drop and WebSocket Live Link integration with LuBench.',
  },
  {
    id: 'plugin-mcp-bridge',
    name: 'Lunity AI MCP Server Bridge',
    version: '0.20.0',
    author: 'LuminaEngineOrg',
    enabled: true,
    description: 'Exposes active scene inspection & project health over HTTP JSON-RPC MCP.',
  },
  {
    id: 'plugin-auto-batch',
    name: 'Static Mesh Auto-Batcher Helper',
    version: '0.20.0',
    author: 'LuminaEngineOrg',
    enabled: true,
    description: 'Highlights unbatched static props for LuminaEngine InstanceBatcher.',
  },
];

/**
 * Scan active scene & project files for broken references, missing scripts, invalid transforms, or duplicate main cameras.
 */
export function scanProjectHealth(
  scene: LunitySceneDocument,
  projectEntries: FsEntry[],
  compiledScripts: Record<string, CompiledScriptRecord>
): ProjectHealthIssue[] {
  const issues: ProjectHealthIssue[] = [];
  const fileSet = new Set(projectEntries.map((e) => e.relPath));

  let mainCamCount = 0;
  for (const node of scene.nodes) {
    if (node.camera?.isMain) mainCamCount += 1;

    // Check degenerate scale
    if (node.transform.scale.some((s) => s === 0)) {
      issues.push({
        id: `scale-${node.id}`,
        severity: 'warn',
        category: 'transform',
        target: node.name,
        message: 'GameObject has a zero scale axis, which can cause NaN normals or collider failures.',
      });
    }

    // Check missing LuBench source asset (only if project entries are loaded)
    if (
      projectEntries.length > 0 &&
      node.luAsset?.sourcePath &&
      !node.luAsset.sourcePath.startsWith('Assets/Terrain/') &&
      !node.luAsset.sourcePath.startsWith('Assets/LevelDesign/') &&
      !fileSet.has(node.luAsset.sourcePath)
    ) {
      issues.push({
        id: `asset-${node.id}`,
        severity: 'warn',
        category: 'missing-asset',
        target: node.name,
        message: `Referenced LuBench asset "${node.luAsset.sourcePath}" was not found in project files.`,
      });
    }

    // Check missing Prefab file
    if (
      projectEntries.length > 0 &&
      node.prefabInstance?.prefabPath &&
      !fileSet.has(node.prefabInstance.prefabPath)
    ) {
      issues.push({
        id: `prefab-${node.id}`,
        severity: 'error',
        category: 'missing-prefab',
        target: node.name,
        message: `Missing Prefab source "${node.prefabInstance.prefabPath}".`,
      });
    }

    // Check missing Script / Component classes
    for (const cmp of node.components) {
      const isBuiltin = Boolean(getComponentSchema(cmp.type));
      const isUserScript = Boolean(compiledScripts[cmp.type]);
      if (!isBuiltin && !isUserScript) {
        issues.push({
          id: `script-${node.id}-${cmp.id}`,
          severity: 'error',
          category: 'missing-script',
          target: node.name,
          message: `Missing script or component class "${cmp.type}".`,
        });
      }
    }
  }

  if (mainCamCount === 0) {
    issues.push({
      id: 'cam-none',
      severity: 'warn',
      category: 'camera',
      target: scene.name,
      message: 'No Main Camera marked in scene — Game View will use fallback camera.',
    });
  } else if (mainCamCount > 1) {
    issues.push({
      id: 'cam-multi',
      severity: 'warn',
      category: 'camera',
      target: scene.name,
      message: `${mainCamCount} cameras are marked as Main Camera.`,
    });
  }

  return issues;
}
