import { describe, expect, it } from 'vitest';
import { SceneSerializer } from '@lumina-engine/core';
import {
  createDefaultComponentProps,
  searchComponentSchemas,
} from '../src/core/componentRegistry';
import { buildTemplateScene } from '../src/core/projectFs';
import {
  buildFlatHierarchy,
  duplicateNodesWithSubtrees,
  exportToLuminaSceneFile,
  filterSceneNodes,
  importFromSceneFileJson,
  isDescendant,
} from '../src/core/sceneBridge';

describe('sceneBridge & componentRegistry', () => {
  it('detects hierarchy cycles and builds nested flat trees cleanly', () => {
    const doc = buildTemplateScene('empty-3d', 'TreeTest');
    const [a, b, c] = doc.nodes;
    b.parentId = a.id;
    c.parentId = b.id;

    expect(isDescendant(doc.nodes, a.id, c.id)).toBe(true);
    expect(isDescendant(doc.nodes, c.id, a.id)).toBe(false);

    const flat = buildFlatHierarchy(doc.nodes, new Set());
    expect(flat.find((x) => x.node.id === c.id)?.depth).toBe(2);

    const collapsed = buildFlatHierarchy(doc.nodes, new Set([a.id]));
    expect(collapsed.some((x) => x.node.id === b.id)).toBe(false);
  });

  it('duplicates entire parent-child subtrees without losing child links', () => {
    const doc = buildTemplateScene('empty-3d', 'DupTest');
    const [parent, child] = doc.nodes;
    child.parentId = parent.id;

    const { nextNodes, newRootIds } = duplicateNodesWithSubtrees(doc.nodes, [parent.id]);
    expect(newRootIds.length).toBe(1);
    expect(nextNodes.length).toBe(doc.nodes.length + 2);
    const clonedChild = nextNodes.find((n) => n.parentId === newRootIds[0]);
    expect(clonedChild).toBeDefined();
    expect(clonedChild?.name).toBe(child.name);
  });

  it('filters hierarchy by name, tag (t:), and component (c:)', () => {
    const doc = buildTemplateScene('first-person', 'FilterTest');
    expect(filterSceneNodes(doc.nodes, 't:Player').length).toBe(1);
    expect(filterSceneNodes(doc.nodes, 'c:CapsuleCollider').length).toBe(1);
    expect(filterSceneNodes(doc.nodes, 'Cover').length).toBe(1);
  });

  it('exports .luscene files that deserialize cleanly in native LuminaEngine SceneSerializer', () => {
    const doc = buildTemplateScene('physics-sandbox', 'PhysicsArena');
    const exported = exportToLuminaSceneFile(doc);
    const json = JSON.stringify(exported);

    // Verify native @lumina-engine/core SceneSerializer accepts our .luscene!
    const luminaScene = SceneSerializer.deserializeScene(json);
    expect(luminaScene.name).toBe('PhysicsArena');
    expect(luminaScene.gameObjects.length).toBe(doc.nodes.length);

    // Verify round-trip back into Lunity
    const reimported = importFromSceneFileJson(json);
    expect(reimported.nodes.length).toBe(doc.nodes.length);
  });

  it('searches component registry and builds defaults', () => {
    expect(searchComponentSchemas('collider').length).toBeGreaterThanOrEqual(4);
    const rbProps = createDefaultComponentProps('RigidBody');
    expect(rbProps.mass).toBe(1);
    expect(rbProps.useGravity).toBe(true);
  });
});

