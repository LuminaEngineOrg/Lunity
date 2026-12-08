import { describe, expect, it } from 'vitest';
import {
  computeFocusDistance,
  degToRadTuple,
  findNearestVertex,
  getOrientationVector,
  radToDegTuple,
  snapScalar,
  snapVec3,
} from '../src/core/viewportMath';

describe('viewportMath', () => {
  it('snaps scalars and vec3 tuples cleanly', () => {
    expect(snapScalar(1.37, 0.5)).toBe(1.5);
    expect(snapScalar(-0.62, 0.25)).toBe(-0.5);
    expect(snapVec3([1.2, 2.8, -0.4], 0.5)).toEqual([1, 3, -0.5]);
  });

  it('converts degrees and radians losslessly', () => {
    const deg: [number, number, number] = [45, -90, 180];
    const rad = degToRadTuple(deg);
    expect(radToDegTuple(rad)).toEqual(deg);
  });

  it('computes sensible camera framing distances and orientation vectors', () => {
    expect(computeFocusDistance(1, 60)).toBeGreaterThan(2);
    expect(computeFocusDistance(10, 60)).toBeGreaterThan(computeFocusDistance(1, 60));
    expect(getOrientationVector('right')).toEqual([1, 0, 0]);
    expect(getOrientationVector('front')).toEqual([0, 0, 1]);
  });

  it('finds nearest vertex within maxDistance for Vertex Snap', () => {
    const pts = [
      { x: 0, y: 0, z: 0 },
      { x: 2, y: 1, z: 0 },
      { x: 5, y: 5, z: 5 },
    ];
    expect(findNearestVertex({ x: 1.9, y: 0.9, z: 0.1 }, pts, 2)).toEqual({
      x: 2,
      y: 1,
      z: 0,
    });
    expect(findNearestVertex({ x: 100, y: 0, z: 0 }, pts, 2)).toBeNull();
  });
});

