import { describe, expect, it } from 'vitest';
import { scanProjectHealth } from '../src/core/ecosystemTools';
import { buildTemplateScene } from '../src/core/projectFs';

describe('ecosystemTools (Project Health Scanner)', () => {
  it('detects missing script classes, degenerate zero scale, and missing prefabs', () => {
    const doc = buildTemplateScene('empty-3d', 'HealthTest');
    const cube = doc.nodes.find((n) => n.name === 'Hero Cube')!;
    cube.transform.scale = [1, 0, 1];
    cube.components.push({
      id: 'cmp-broken',
      type: 'NonExistentBehavior',
      enabled: true,
      props: {},
    });
    cube.prefabInstance = {
      prefabPath: 'Prefabs/Deleted.luprefab.json',
      sourceNodeId: 'x',
    };

    const issues = scanProjectHealth(
      doc,
      [{ name: 'Main.luscene', path: 'Scenes/Main.luscene', relPath: 'Scenes/Main.luscene', isDir: false, sizeBytes: 10, modifiedMs: 0, extension: 'luscene' }],
      {}
    );
    expect(issues.some((i) => i.category === 'missing-script')).toBe(true);
    expect(issues.some((i) => i.category === 'missing-prefab')).toBe(true);
    expect(issues.some((i) => i.category === 'transform')).toBe(true);
  });
});
