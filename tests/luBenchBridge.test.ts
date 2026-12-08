import { describe, expect, it } from 'vitest';
import {
  classifyAssetKind,
  createAssetMeta,
  isLuBenchEditable,
  parseLuBenchAssetToNodes,
  parseLuShaderJson,
  SAMPLE_LUBENCH_CRATE_ASSET,
  SAMPLE_LUBENCH_HOLO_SHADER,
} from '../src/core/luBenchBridge';

describe('luBenchBridge', () => {
  it('classifies LuBench and standard game asset extensions accurately', () => {
    expect(classifyAssetKind('Assets/Models/Car.luasset.json')).toBe('luasset');
    expect(classifyAssetKind('Prefabs/Turret.luprefab.json')).toBe('prefab');
    expect(classifyAssetKind('Assets/Shaders/Water.lushader.json')).toBe('lushader');
    expect(classifyAssetKind('Assets/Lumina_GT_Coupe.lubench.json')).toBe('lubench');
    expect(classifyAssetKind('Scenes/Main.luscene')).toBe('scene');
    expect(classifyAssetKind('Scripts/Player.ts')).toBe('script');
    expect(isLuBenchEditable('luasset')).toBe(true);
    expect(isLuBenchEditable('script')).toBe(false);
  });

  it('creates deterministic-structure .meta GUID descriptors', () => {
    const meta = createAssetMeta('Assets/Models/Crate.luasset.json');
    expect(meta.format).toBe('lunity-meta');
    expect(meta.guid).toMatch(/^[0-9a-f-]{36}$/i);
    expect(meta.lubenchRoundTrip).toBe(true);
  });

  it('parses single .luasset.json including collider and rigidBody into SceneNodeData', () => {
    const nodes = parseLuBenchAssetToNodes(
      JSON.stringify(SAMPLE_LUBENCH_CRATE_ASSET),
      'Assets/Models/LuminaCrate.luasset.json',
      [2, 1, -3]
    );
    expect(nodes.length).toBe(1);
    expect(nodes[0].name).toBe('LuBench Sci-Fi Crate');
    expect(nodes[0].transform.position).toEqual([2, 1, -3]);
    expect(nodes[0].components.map((c) => c.type)).toContain('BoxCollider');
    expect(nodes[0].components.map((c) => c.type)).toContain('RigidBody');
  });

  it('parses multi-object .lubench.json workspace with parent-child links & custom meshData', () => {
    const workspace = {
      name: 'GT_Coupe',
      objects: [
        {
          id: 'chassis',
          name: 'Chassis',
          parentId: null,
          position: [0, 0.6, 0],
          evaluatedMesh: {
            positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
            indices: [0, 1, 2],
          },
          collider: { type: 'box', size: [2, 1, 4] },
        },
        {
          id: 'wheel_fl',
          name: 'Wheel_FL',
          parentId: 'chassis',
          type: 'cylinder',
          position: [-1, -0.3, 1.4],
          joint: { type: 'wheel', axis: [1, 0, 0] },
        },
      ],
    };

    const nodes = parseLuBenchAssetToNodes(
      JSON.stringify(workspace),
      'Assets/Models/GT_Coupe.lubench.json',
      [5, 0, 5]
    );
    // Root wrapper + 2 child objects
    expect(nodes.length).toBe(3);
    const chassis = nodes.find((n) => n.name === 'Chassis');
    const wheel = nodes.find((n) => n.name === 'Wheel_FL');
    expect(chassis?.luAsset?.meshData?.positions.length).toBe(9);
    expect(wheel?.parentId).toBe(chassis?.id);
    expect(wheel?.components.some((c) => c.type === 'Joint')).toBe(true);
  });

  it('parses .lushader.json into a live ShaderData structure', () => {
    const shader = parseLuShaderJson(
      JSON.stringify(SAMPLE_LUBENCH_HOLO_SHADER),
      'Assets/Shaders/HoloPulse.lushader.json'
    );
    expect(shader.name).toBe('HoloPulse Shader');
    expect(shader.fragmentShader).toContain('uTime');
  });
});

