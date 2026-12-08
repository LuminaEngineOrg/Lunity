import type { LunitySceneDocument, SceneNodeData } from './types';
import { DEG2RAD, radToDegTuple } from './viewportMath';

export interface FlatHierarchyItem {
  node: SceneNodeData;
  depth: number;
  hasChildren: boolean;
}

export function isDescendant(
  nodes: SceneNodeData[],
  candidateChildId: string,
  potentialParentId: string
): boolean {
  if (candidateChildId === potentialParentId) return true;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let cur = byId.get(potentialParentId)?.parentId ?? null;
  const visited = new Set<string>();
  while (cur) {
    if (cur === candidateChildId) return true;
    if (visited.has(cur)) break;
    visited.add(cur);
    cur = byId.get(cur)?.parentId ?? null;
  }
  return false;
}

export function collectSubtreeIds(nodes: SceneNodeData[], rootId: string): string[] {
  const result: string[] = [];
  const queue = [rootId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    for (const n of nodes) {
      if (n.parentId === id) queue.push(n.id);
    }
  }
  return result;
}

export function duplicateNodesWithSubtrees(
  nodes: SceneNodeData[],
  selectedIds: string[]
): { nextNodes: SceneNodeData[]; newRootIds: string[] } {
  const selectedSet = new Set(selectedIds);
  // Only duplicate top-most selected nodes so children aren't duplicated twice
  const topSelected = selectedIds.filter((id) => {
    const n = nodes.find((x) => x.id === id);
    if (!n) return false;
    let p = n.parentId;
    while (p) {
      if (selectedSet.has(p)) return false;
      p = nodes.find((x) => x.id === p)?.parentId ?? null;
    }
    return true;
  });

  const clones: SceneNodeData[] = [];
  const newRootIds: string[] = [];
  const stamp = Date.now().toString(36);
  let seq = 1;

  for (const rootId of topSelected) {
    const subtreeIds = collectSubtreeIds(nodes, rootId);
    const idMap = new Map<string, string>();
    for (const oldId of subtreeIds) {
      idMap.set(oldId, `node-dup-${stamp}-${seq++}`);
    }

    for (const oldId of subtreeIds) {
      const orig = nodes.find((n) => n.id === oldId);
      if (!orig) continue;
      const cloned: SceneNodeData = JSON.parse(JSON.stringify(orig));
      cloned.id = idMap.get(oldId)!;
      if (oldId === rootId) {
        cloned.name = `${orig.name} (Copy)`;
        cloned.transform.position = [
          orig.transform.position[0] + 0.5,
          orig.transform.position[1],
          orig.transform.position[2] + 0.5,
        ];
        newRootIds.push(cloned.id);
      } else if (orig.parentId && idMap.has(orig.parentId)) {
        cloned.parentId = idMap.get(orig.parentId)!;
      }
      cloned.components = cloned.components.map((c) => ({
        ...c,
        id: `cmp-dup-${stamp}-${seq++}`,
      }));
      clones.push(cloned);
    }
  }

  return { nextNodes: [...nodes, ...clones], newRootIds };
}

export function filterSceneNodes(nodes: SceneNodeData[], query: string): SceneNodeData[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;

  if (q.startsWith('t:')) {
    const tagQ = q.slice(2).trim();
    return nodes.filter((n) => n.tag.toLowerCase().includes(tagQ));
  }
  if (q.startsWith('c:')) {
    const compQ = q.slice(2).trim();
    return nodes.filter((n) =>
      n.components.some((c) => c.type.toLowerCase().includes(compQ))
    );
  }
  return nodes.filter(
    (n) =>
      n.name.toLowerCase().includes(q) ||
      n.tag.toLowerCase().includes(q) ||
      n.components.some((c) => c.type.toLowerCase().includes(q))
  );
}

export function buildFlatHierarchy(
  nodes: SceneNodeData[],
  collapsedIds: Set<string>,
  searchQuery = ''
): FlatHierarchyItem[] {
  const trimmed = searchQuery.trim();
  if (trimmed) {
    return filterSceneNodes(nodes, trimmed).map((node) => ({
      node,
      depth: 0,
      hasChildren: false,
    }));
  }

  const childrenMap = new Map<string | null, SceneNodeData[]>();
  const validIds = new Set(nodes.map((n) => n.id));
  for (const node of nodes) {
    const parentKey = node.parentId && validIds.has(node.parentId) ? node.parentId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(node);
    childrenMap.set(parentKey, list);
  }

  const out: FlatHierarchyItem[] = [];
  const visit = (parentId: string | null, depth: number) => {
    const list = childrenMap.get(parentId) ?? [];
    for (const node of list) {
      const kids = childrenMap.get(node.id) ?? [];
      const hasChildren = kids.length > 0;
      out.push({ node, depth, hasChildren });
      if (hasChildren && !collapsedIds.has(node.id)) {
        visit(node.id, depth + 1);
      }
    }
  };
  visit(null, 0);
  return out;
}

/**
 * Export LunitySceneDocument into a LuminaEngine SceneSerializer-compatible `.luscene` document
 * while preserving full Lunity editor metadata (`lunityEditor`) for lossless round-trip editing.
 */
export interface LuminaSerializedGameObject {
  id: string;
  name: string;
  active: boolean;
  tag: string;
  layer: number;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number]; // radians for LuminaEngine
    scale: [number, number, number];
  };
  geometry?: { type: string } | null;
  material?: {
    type: 'standard';
    color: string;
    roughness: number;
    metalness: number;
    emissive: string;
    emissiveIntensity: number;
    wireframe: boolean;
  } | null;
  components: Array<{ type: string; enabled: boolean; [key: string]: unknown }>;
  children: LuminaSerializedGameObject[];
  userData?: Record<string, unknown>;
}

export interface LuminaSceneFile {
  format: 'luscene';
  version: number;
  name: string;
  background: string;
  fog: { type: 'linear'; color: string; near: number; far: number } | null;
  gameObjects: LuminaSerializedGameObject[];
  lunityDocument: LunitySceneDocument;
}

export function exportToLuminaSceneFile(doc: LunitySceneDocument): LuminaSceneFile {
  const validIds = new Set(doc.nodes.map((n) => n.id));
  const byParent = new Map<string | null, SceneNodeData[]>();
  for (const n of doc.nodes) {
    const key = n.parentId && validIds.has(n.parentId) ? n.parentId : null;
    const arr = byParent.get(key) ?? [];
    arr.push(n);
    byParent.set(key, arr);
  }

  const serializeNode = (n: SceneNodeData): LuminaSerializedGameObject => ({
    id: n.id,
    name: n.name,
    active: n.active,
    tag: n.tag,
    layer: n.layer,
    transform: {
      position: [...n.transform.position],
      rotation: [
        n.transform.rotation[0] * DEG2RAD,
        n.transform.rotation[1] * DEG2RAD,
        n.transform.rotation[2] * DEG2RAD,
      ],
      scale: [...n.transform.scale],
    },
    geometry: n.primitive ? { type: n.primitive } : null,
    material: n.material
      ? {
          type: 'standard',
          color: n.material.color,
          roughness: n.material.roughness,
          metalness: n.material.metalness,
          emissive: n.material.emissive,
          emissiveIntensity: n.material.emissiveIntensity,
          wireframe: n.material.wireframe,
        }
      : null,
    components: n.components.map((c) => ({
      type: c.type,
      enabled: c.enabled,
      ...c.props,
    })),
    children: (byParent.get(n.id) ?? []).map(serializeNode),
    userData: {
      staticFlags: n.staticFlags,
      light: n.light ?? null,
      camera: n.camera ?? null,
    },
  });

  return {
    format: 'luscene',
    version: 1,
    name: doc.name,
    background: doc.environment.fogColor || '#161b26',
    fog: doc.environment.fogEnabled
      ? {
          type: 'linear',
          color: doc.environment.fogColor,
          near: doc.environment.fogNear,
          far: doc.environment.fogFar,
        }
      : null,
    gameObjects: (byParent.get(null) ?? []).map(serializeNode),
    lunityDocument: doc,
  };
}

export function importFromSceneFileJson(rawJson: string): LunitySceneDocument {
  const parsed = JSON.parse(rawJson) as Partial<LuminaSceneFile & LunitySceneDocument>;

  // Direct lossless Lunity document embedded inside .luscene
  if (parsed.lunityDocument && Array.isArray(parsed.lunityDocument.nodes)) {
    return parsed.lunityDocument;
  }

  // Legacy Stage 0 LunitySceneDocument
  if (Array.isArray(parsed.nodes)) {
    return parsed as LunitySceneDocument;
  }

  // External LuminaEngine SceneSerializer .luscene file!
  if (Array.isArray(parsed.gameObjects)) {
    const nodes: SceneNodeData[] = [];
    let seq = 1;
    const visit = (go: LuminaSerializedGameObject, parentId: string | null) => {
      const id = go.id || `node-imp-${seq++}`;
      const rot = go.transform?.rotation ?? [0, 0, 0];
      nodes.push({
        id,
        name: go.name || `GameObject ${seq}`,
        parentId,
        active: go.active ?? true,
        visible: true,
        locked: false,
        tag: go.tag || 'Untagged',
        layer: go.layer ?? 0,
        staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
        transform: {
          position: (go.transform?.position as [number, number, number]) ?? [0, 0, 0],
          rotation: radToDegTuple(rot as [number, number, number]),
          scale: (go.transform?.scale as [number, number, number]) ?? [1, 1, 1],
        },
        primitive: (go.geometry?.type as SceneNodeData['primitive']) ?? null,
        material: go.material
          ? {
              color: go.material.color ?? '#ffffff',
              roughness: go.material.roughness ?? 0.5,
              metalness: go.material.metalness ?? 0,
              emissive: go.material.emissive ?? '#000000',
              emissiveIntensity: go.material.emissiveIntensity ?? 0,
              wireframe: Boolean(go.material.wireframe),
            }
          : undefined,
        components: (go.components ?? []).map((c, idx) => {
          const { type, enabled, ...rest } = c;
          return {
            id: `cmp-imp-${id}-${idx}`,
            type: type || 'Component',
            enabled: enabled ?? true,
            props: rest,
          };
        }),
      });
      for (const child of go.children ?? []) {
        visit(child, id);
      }
    };

    for (const rootGo of parsed.gameObjects) {
      visit(rootGo, null);
    }

    return {
      format: 'luscene',
      version: 1,
      name: parsed.name || 'ImportedScene',
      environment: {
        preset: 'studio',
        ambientColor: '#9fb4d8',
        ambientIntensity: 0.55,
        fogEnabled: Boolean(parsed.fog),
        fogColor: parsed.fog?.color ?? '#161b26',
        fogNear: parsed.fog?.near ?? 20,
        fogFar: parsed.fog?.far ?? 120,
      },
      nodes,
    };
  }

  throw new Error('Unsupported or malformed .luscene JSON file.');
}

