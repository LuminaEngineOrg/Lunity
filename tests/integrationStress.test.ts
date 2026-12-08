import { describe, expect, it } from 'vitest';
import { buildProjectBundle, createDefaultBuildConfig } from '../src/core/buildPipeline';
import { scanProjectHealth } from '../src/core/ecosystemTools';
import { applyLiveLinkPayloadToScene } from '../src/core/liveLinkManager';
import {
  parseLuBenchAssetToNodes,
  SAMPLE_LUBENCH_CRATE_ASSET,
} from '../src/core/luBenchBridge';
import { bakeNavMeshFromScene, compileVisualGraphToTs, createDefaultVisualGraph } from '../src/core/navMeshAndVisualScript';
import { createPrefabFromSubtree, instantiatePrefabFile } from '../src/core/prefabSystem';
import { analyzeSceneRenderBudget } from '../src/core/profilerAndOptimizer';
import { ProjectFS } from '../src/core/projectFs';
import { exportToLuminaSceneFile, importFromSceneFileJson } from '../src/core/sceneBridge';
import { compileUserScript } from '../src/core/scriptRuntime';
import { scatterFoliageNodes } from '../src/core/terrainTools';
import { createDefaultGameUiCanvas } from '../src/core/uiCanvasSystem';

describe('End-to-End Integration & 1000+ Object Stress Tests (v0.21)', () => {
  it('runs the full LuBench → Lunity → LuminaEngine → Build Pipeline end-to-end', async () => {
    const proj = await ProjectFS.createProject(
      'virtual://e2e-v21',
      'LuminaGrandTest',
      'empty-3d',
      '2.0.0'
    );
    const rawScene = await ProjectFS.readFile(proj.rootPath, proj.manifest.defaultScene);
    let scene = importFromSceneFileJson(rawScene);

    // 1. Spawn LuBench .luasset.json
    const luNodes = parseLuBenchAssetToNodes(
      JSON.stringify(SAMPLE_LUBENCH_CRATE_ASSET),
      'Assets/Models/LuminaCrate.luasset.json',
      [2, 1, 0]
    );
    scene = { ...scene, nodes: [...scene.nodes, ...luNodes] };

    // 2. Patch via LuBench Live Link
    const livePatched = applyLiveLinkPayloadToScene(scene, {
      type: 'material:update',
      assetId: SAMPLE_LUBENCH_CRATE_ASSET.id,
      data: { color: '#3ddc97', metalness: 0.85 },
    });
    scene = livePatched.scene;

    // 3. Create Prefab & instantiate a second copy
    const prefab = createPrefabFromSubtree(scene.nodes, luNodes[0].id, 'GreenCrate');
    const copy = instantiatePrefabFile(prefab, 'Prefabs/GreenCrate.luprefab.json', [-2, 1, 0]);
    scene = { ...scene, nodes: [...scene.nodes, ...copy] };

    // 4. Compile Visual Graph to executable TS Component
    const tsCode = compileVisualGraphToTs(createDefaultVisualGraph());
    const compiled = compileUserScript(tsCode, 'Scripts/PatrolEventGraph.ts');
    expect(compiled.error).toBeNull();

    // 5. Bake NavMesh
    const nav = bakeNavMeshFromScene(scene.nodes, 24, 1.0, 0.45);
    expect(nav.walkableCount).toBeGreaterThan(50);

    // 6. Export to standalone playable HTML5 Build
    const bundle = buildProjectBundle(
      createDefaultBuildConfig('LuminaGrandTest'),
      scene,
      createDefaultGameUiCanvas(),
      { [compiled.className]: compiled }
    );
    expect(bundle.totalBytes).toBeGreaterThan(2500);

    // 7. Health scan finds zero errors on valid scene
    const issues = scanProjectHealth(scene, [], { [compiled.className]: compiled });
    expect(issues.filter((i) => i.severity === 'error').length).toBe(0);
  });

  it('handles 1,000+ scene objects cleanly in serialization and InstanceBatcher analysis', () => {
    const base = importFromSceneFileJson(
      JSON.stringify(
        exportToLuminaSceneFile({
          format: 'luscene',
          version: 1,
          name: 'Stress1000',
          environment: {
            preset: 'studio',
            ambientColor: '#ffffff',
            ambientIntensity: 0.5,
            fogEnabled: false,
            fogColor: '#141923',
            fogNear: 20,
            fogFar: 120,
          },
          nodes: scatterFoliageNodes(1050, 120, 19),
        })
      )
    );

    expect(base.nodes.length).toBe(1050);
    const report = analyzeSceneRenderBudget(base.nodes, 25);
    expect(report.rawDrawCalls).toBe(1050);
    expect(report.batchedDrawCalls).toBe(1);
    expect(report.savedDrawCalls).toBe(1049);
  });
});
