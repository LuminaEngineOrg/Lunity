import { describe, expect, it } from 'vitest';
import {
  buildSplineRoadNode,
  buildTerrainSceneNode,
  generateProceduralHeights,
  scatterFoliageNodes,
  sculptHeightfield,
} from '../src/core/terrainTools';

describe('terrainTools', () => {
  it('generates and sculpts heightfields into valid 3D mesh buffers', () => {
    const segs = 8;
    const flat = new Array<number>((segs + 1) * (segs + 1)).fill(0);
    const raised = sculptHeightfield(flat, segs, 0.5, 0.5, 2.5, 2.0, 'raise');
    const centerIdx = 4 * (segs + 1) + 4;
    expect(raised[centerIdx]).toBeGreaterThan(1.5);

    const terrainNode = buildTerrainSceneNode({
      name: 'Hills',
      width: 30,
      depth: 30,
      segments: segs,
      heights: generateProceduralHeights(segs, 3, 0.2, 5),
      color: '#3f6212',
    });
    expect(terrainNode.luAsset?.meshData?.positions.length).toBe((segs + 1) * (segs + 1) * 3);
    expect(terrainNode.luAsset?.meshData?.indices?.length).toBe(segs * segs * 6);
  });

  it('builds 3D spline tracks and static-batched foliage scatter nodes', () => {
    const road = buildSplineRoadNode(
      [
        [0, 0, 0],
        [10, 0, 0],
        [10, 0, 10],
        [0, 0, 10],
      ],
      6,
      true
    );
    expect(road.luAsset?.meshData?.positions.length).toBeGreaterThan(24);
    const trees = scatterFoliageNodes(10, 20, 3);
    expect(trees.length).toBe(10);
    expect(trees.every((t) => t.staticFlags.batching)).toBe(true);
  });
});
