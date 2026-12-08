import { collectSubtreeIds } from './sceneBridge';
import type { SceneNodeData } from './types';

export interface LunityPrefabFile {
  format: 'luprefab';
  version: number;
  name: string;
  rootNodeId: string;
  basePrefabPath?: string;
  nodes: SceneNodeData[];
}

export interface PrefabOverrideDiff {
  field: string;
  instanceValue: unknown;
  sourceValue: unknown;
}

let prefabInstanceSeq = 1;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * Create a self-contained Lunity `.luprefab.json` document from a root GameObject and its subtree.
 */
export function createPrefabFromSubtree(
  allNodes: SceneNodeData[],
  rootId: string,
  prefabName?: string,
  basePrefabPath?: string
): LunityPrefabFile {
  const ids = collectSubtreeIds(allNodes, rootId);
  const idSet = new Set(ids);
  const subtree = allNodes
    .filter((n) => idSet.has(n.id))
    .map((n) => {
      const c = clone(n);
      if (c.id === rootId) {
        c.parentId = null;
      }
      return c;
    });

  const root = subtree.find((n) => n.id === rootId) ?? subtree[0];
  if (!root) {
    throw new Error(`Cannot create prefab: root node "${rootId}" not found.`);
  }

  return {
    format: 'luprefab',
    version: 1,
    name: prefabName || root.name,
    rootNodeId: root.id,
    basePrefabPath,
    nodes: subtree,
  };
}

/**
 * Instantiate a Lunity `.luprefab.json` into SceneNodeData[] with `prefabInstance` tracking links.
 */
export function instantiatePrefabFile(
  prefab: LunityPrefabFile,
  prefabPath: string,
  spawnPosition: [number, number, number] = [0, 0.75, 0]
): SceneNodeData[] {
  const stamp = `${Date.now().toString(36)}-${prefabInstanceSeq++}`;
  let seq = 1;
  const idMap = new Map<string, string>();
  for (const n of prefab.nodes) {
    idMap.set(n.id, `node-pf-${stamp}-${seq++}`);
  }

  return prefab.nodes.map((src) => {
    const inst = clone(src);
    const newId = idMap.get(src.id)!;
    inst.id = newId;
    if (src.id === prefab.rootNodeId) {
      inst.parentId = null;
      inst.transform.position = [...spawnPosition];
    } else if (src.parentId && idMap.has(src.parentId)) {
      inst.parentId = idMap.get(src.parentId)!;
    }
    inst.components = inst.components.map((c) => ({
      ...c,
      id: `cmp-pf-${stamp}-${seq++}`,
    }));
    // Preserve nested prefab links if child already points to a nested prefab, otherwise bind to this prefab
    if (!inst.prefabInstance || src.id === prefab.rootNodeId) {
      inst.prefabInstance = {
        prefabPath,
        sourceNodeId: src.id,
        basePrefabPath: prefab.basePrefabPath,
      };
    }
    return inst;
  });
}

/**
 * Compare a live prefab instance node against its source prefab node and list all overrides.
 * (Root position is excluded by default, matching Unity's prefab override rules.)
 */
export function computePrefabOverrides(
  instanceNode: SceneNodeData,
  sourceNode: SceneNodeData,
  isRootInstance = true
): PrefabOverrideDiff[] {
  const diffs: PrefabOverrideDiff[] = [];

  const check = (field: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diffs.push({ field, instanceValue: a, sourceValue: b });
    }
  };

  check('name', instanceNode.name, sourceNode.name);
  check('active', instanceNode.active, sourceNode.active);
  check('tag', instanceNode.tag, sourceNode.tag);
  check('layer', instanceNode.layer, sourceNode.layer);
  if (!isRootInstance) {
    check('transform.position', instanceNode.transform.position, sourceNode.transform.position);
  }
  check('transform.rotation', instanceNode.transform.rotation, sourceNode.transform.rotation);
  check('transform.scale', instanceNode.transform.scale, sourceNode.transform.scale);
  check('material', instanceNode.material ?? null, sourceNode.material ?? null);
  check('light', instanceNode.light ?? null, sourceNode.light ?? null);
  check('shader', instanceNode.shader?.name ?? null, sourceNode.shader?.name ?? null);

  const normComps = (n: SceneNodeData) =>
    n.components.map((c) => ({ type: c.type, enabled: c.enabled, props: c.props }));
  check('components', normComps(instanceNode), normComps(sourceNode));

  return diffs;
}

/**
 * Revert a prefab instance node back to its source prefab definition (preserving root world position & IDs).
 */
export function revertInstanceNodeToSource(
  instanceNode: SceneNodeData,
  sourceNode: SceneNodeData
): SceneNodeData {
  const reverted = clone(sourceNode);
  reverted.id = instanceNode.id;
  reverted.parentId = instanceNode.parentId;
  reverted.prefabInstance = instanceNode.prefabInstance;
  if (!instanceNode.parentId) {
    reverted.transform.position = [...instanceNode.transform.position];
  }
  reverted.components = reverted.components.map((c, idx) => ({
    ...c,
    id: instanceNode.components[idx]?.id ?? `cmp-rev-${Date.now().toString(36)}-${idx}`,
  }));
  return reverted;
}

/**
 * Apply instance overrides back into the source PrefabFile definition.
 */
export function applyInstanceToPrefabFile(
  prefab: LunityPrefabFile,
  instanceNode: SceneNodeData
): LunityPrefabFile {
  const sourceId = instanceNode.prefabInstance?.sourceNodeId;
  if (!sourceId) return prefab;
  const nextNodes = prefab.nodes.map((n) => {
    if (n.id !== sourceId) return n;
    const updated = clone(instanceNode);
    updated.id = n.id;
    updated.parentId = n.parentId;
    updated.prefabInstance = undefined;
    if (n.id === prefab.rootNodeId) {
      updated.transform.position = [...n.transform.position];
    }
    return updated;
  });
  return { ...prefab, nodes: nextNodes };
}

/**
 * Propagate an updated PrefabFile to every linked instance in a scene document.
 */
export function propagatePrefabToSceneNodes(
  sceneNodes: SceneNodeData[],
  prefabPath: string,
  updatedPrefab: LunityPrefabFile
): SceneNodeData[] {
  const sourceById = new Map(updatedPrefab.nodes.map((n) => [n.id, n]));
  return sceneNodes.map((node) => {
    if (node.prefabInstance?.prefabPath !== prefabPath) return node;
    const src = sourceById.get(node.prefabInstance.sourceNodeId);
    if (!src) return node;
    return revertInstanceNodeToSource(node, src);
  });
}

/**
 * Unpack a prefab instance (and optionally its children) into regular independent scene GameObjects.
 */
export function unpackPrefabSubtree(
  sceneNodes: SceneNodeData[],
  rootInstanceId: string
): SceneNodeData[] {
  const subtreeSet = new Set(collectSubtreeIds(sceneNodes, rootInstanceId));
  return sceneNodes.map((n) =>
    subtreeSet.has(n.id) ? { ...n, prefabInstance: undefined } : n
  );
}
