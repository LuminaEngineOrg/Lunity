import { describe, expect, it } from 'vitest';
import {
  applyInstanceToPrefabFile,
  computePrefabOverrides,
  createPrefabFromSubtree,
  instantiatePrefabFile,
  propagatePrefabToSceneNodes,
  revertInstanceNodeToSource,
  unpackPrefabSubtree,
} from '../src/core/prefabSystem';
import { buildTemplateScene } from '../src/core/projectFs';

describe('prefabSystem', () => {
  it('creates a .luprefab from a parent-child subtree and instantiates linked instances', () => {
    const doc = buildTemplateScene('empty-3d', 'PrefabTest');
    const cube = doc.nodes.find((n) => n.name === 'Hero Cube')!;
    const child = {
      ...JSON.parse(JSON.stringify(cube)),
      id: 'node-child-turret',
      name: 'Turret Head',
      parentId: cube.id,
    };
    const all = [...doc.nodes, child];

    const prefab = createPrefabFromSubtree(all, cube.id, 'HeroTurret');
    expect(prefab.format).toBe('luprefab');
    expect(prefab.nodes.length).toBe(2);

    const inst = instantiatePrefabFile(prefab, 'Prefabs/HeroTurret.luprefab.json', [4, 1, 2]);
    expect(inst.length).toBe(2);
    expect(inst[0].transform.position).toEqual([4, 1, 2]);
    expect(inst[0].prefabInstance?.prefabPath).toBe('Prefabs/HeroTurret.luprefab.json');
    expect(inst[1].parentId).toBe(inst[0].id);
  });

  it('detects overrides, applies to source prefab, propagates to other instances, reverts & unpacks', () => {
    const doc = buildTemplateScene('empty-3d', 'OverrideTest');
    const cube = doc.nodes.find((n) => n.name === 'Hero Cube')!;
    const prefab = createPrefabFromSubtree(doc.nodes, cube.id, 'CratePrefab');

    const instA = instantiatePrefabFile(prefab, 'Prefabs/CratePrefab.luprefab.json', [0, 1, 0])[0];
    const instB = instantiatePrefabFile(prefab, 'Prefabs/CratePrefab.luprefab.json', [3, 1, 0])[0];

    // Modify instA color & scale
    instA.material!.color = '#ff5c72';
    instA.transform.scale = [2, 2, 2];

    const diffs = computePrefabOverrides(instA, prefab.nodes[0], true);
    expect(diffs.map((d) => d.field)).toContain('material');
    expect(diffs.map((d) => d.field)).toContain('transform.scale');

    // Revert returns to prefab defaults while preserving world position
    const reverted = revertInstanceNodeToSource(instA, prefab.nodes[0]);
    expect(reverted.material?.color).toBe(cube.material?.color);
    expect(reverted.transform.position).toEqual([0, 1, 0]);

    // Apply instA changes to prefab and propagate to instB
    const updatedPrefab = applyInstanceToPrefabFile(prefab, instA);
    const propagated = propagatePrefabToSceneNodes(
      [instA, instB],
      'Prefabs/CratePrefab.luprefab.json',
      updatedPrefab
    );
    expect(propagated[1].material?.color).toBe('#ff5c72');
    expect(propagated[1].transform.position).toEqual([3, 1, 0]);

    // Unpack removes prefabInstance link
    const unpacked = unpackPrefabSubtree(propagated, instA.id);
    expect(unpacked[0].prefabInstance).toBeUndefined();
    expect(unpacked[1].prefabInstance).toBeDefined();
  });
});

