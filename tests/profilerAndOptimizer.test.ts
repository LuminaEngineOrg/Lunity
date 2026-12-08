import { describe, expect, it } from 'vitest';
import { analyzeSceneRenderBudget } from '../src/core/profilerAndOptimizer';
import { scatterFoliageNodes } from '../src/core/terrainTools';

describe('profilerAndOptimizer', () => {
  it('calculates InstanceBatcher draw call savings and LOD/CullHint culling', () => {
    const trees = scatterFoliageNodes(15, 25, 9);
    // Attach LODComponent to half of the trees
    trees.slice(0, 5).forEach((t, i) => {
      t.components.push({
        id: `lod-${i}`,
        type: 'LODComponent',
        enabled: true,
        props: { lod1Distance: 20, lod2Distance: 50, cullDistance: 100 },
      });
    });

    const nearReport = analyzeSceneRenderBudget(trees, 10);
    expect(nearReport.rawDrawCalls).toBe(15);
    expect(nearReport.batchedDrawCalls).toBe(1);
    expect(nearReport.savedDrawCalls).toBe(14);

    const farReport = analyzeSceneRenderBudget(trees, 130);
    expect(farReport.culledAtDistance).toBe(5);
  });
});
