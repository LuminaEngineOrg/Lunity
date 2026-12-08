import { describe, expect, it } from 'vitest';
import { buildTemplateScene, ProjectFS } from '../src/core/projectFs';
import type { LunitySceneDocument } from '../src/core/types';

describe('ProjectFS (Virtual mode)', () => {
  it('creates all 3 templates with standard Unity-like folders and valid .luscene', async () => {
    const templates = ['empty-3d', 'first-person', 'physics-sandbox'] as const;
    for (const tpl of templates) {
      const res = await ProjectFS.createProject(
        `virtual://test-${tpl}`,
        `Test ${tpl}`,
        tpl,
        '2.0.0'
      );
      expect(res.manifest.template).toBe(tpl);
      expect(res.storageMode).toBe('virtual');
      const relPaths = res.entries.map((e) => e.relPath);
      expect(relPaths).toContain('Scenes/Main.luscene');
      expect(relPaths).toContain('Assets');
      expect(relPaths).toContain('Prefabs');
      expect(relPaths).toContain('Scripts');

      const sceneRaw = await ProjectFS.readFile(res.rootPath, 'Scenes/Main.luscene');
      const parsed = JSON.parse(sceneRaw) as LunitySceneDocument;
      expect(parsed.format).toBe('luscene');
      expect(parsed.nodes.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('writes and reads back updated scene files', async () => {
    const res = await ProjectFS.createProject(
      'virtual://test-rw',
      'RW Project',
      'empty-3d',
      '2.0.0'
    );
    const updated = buildTemplateScene('physics-sandbox', 'Arena');
    await ProjectFS.writeFile(res.rootPath, 'Scenes/Arena.luscene', JSON.stringify(updated));
    const readBack = JSON.parse(
      await ProjectFS.readFile(res.rootPath, 'Scenes/Arena.luscene')
    ) as LunitySceneDocument;
    expect(readBack.name).toBe('Arena');
    expect(readBack.nodes.some((n) => n.name === 'Vehicle Chassis')).toBe(true);
  });
});

