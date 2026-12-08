import { describe, expect, it } from 'vitest';
import { applyLiveLinkPayloadToScene } from '../src/core/liveLinkManager';
import {
  parseLuBenchAssetToNodes,
  SAMPLE_LUBENCH_CRATE_ASSET,
  SAMPLE_LUBENCH_HOLO_SHADER,
} from '../src/core/luBenchBridge';
import { buildTemplateScene } from '../src/core/projectFs';

describe('LiveLinkManager', () => {
  it('hot-patches bound LuBench asset instances on asset:update & material:update', () => {
    const baseScene = buildTemplateScene('empty-3d', 'LiveTest');
    const crateNodes = parseLuBenchAssetToNodes(
      JSON.stringify(SAMPLE_LUBENCH_CRATE_ASSET),
      'Assets/Models/LuminaCrate.luasset.json'
    );
    const sceneWithCrate = {
      ...baseScene,
      nodes: [...baseScene.nodes, ...crateNodes],
    };

    const matRes = applyLiveLinkPayloadToScene(sceneWithCrate, {
      type: 'material:update',
      assetId: SAMPLE_LUBENCH_CRATE_ASSET.id,
      data: { color: '#ff5c72', roughness: 0.12 },
    });

    expect(matRes.changedCount).toBe(1);
    const updatedCrate = matRes.scene.nodes.find((n) => n.name === 'LuBench Sci-Fi Crate');
    expect(updatedCrate?.material?.color).toBe('#ff5c72');
    expect(updatedCrate?.material?.roughness).toBe(0.12);
  });

  it('hot-reloads GLSL shaders on shader:update and syncs environment presets', () => {
    const baseScene = buildTemplateScene('empty-3d', 'ShaderLive');
    const shaderRes = applyLiveLinkPayloadToScene(baseScene, {
      type: 'shader:update',
      assetId: '*',
      data: SAMPLE_LUBENCH_HOLO_SHADER,
    });
    expect(shaderRes.changedCount).toBe(baseScene.nodes.length);
    expect(shaderRes.scene.nodes[0].shader?.name).toBe('HoloPulse Shader');

    const envRes = applyLiveLinkPayloadToScene(shaderRes.scene, {
      type: 'environment:update',
      data: { preset: 'sunset_golden', ambientIntensity: 0.85 },
    });
    expect(envRes.scene.environment.preset).toBe('sunset');
    expect(envRes.scene.environment.ambientIntensity).toBe(0.85);
  });

  it('spawns a new live asset automatically if no bound instance exists yet', () => {
    const baseScene = buildTemplateScene('empty-3d', 'SpawnLive');
    const res = applyLiveLinkPayloadToScene(baseScene, {
      type: 'asset:update',
      assetId: SAMPLE_LUBENCH_CRATE_ASSET.id,
      data: SAMPLE_LUBENCH_CRATE_ASSET,
    });
    expect(res.scene.nodes.length).toBe(baseScene.nodes.length + 1);
  });
});

