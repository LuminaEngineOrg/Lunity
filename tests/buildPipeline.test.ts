import { describe, expect, it } from 'vitest';
import {
  buildProjectBundle,
  createDefaultBuildConfig,
} from '../src/core/buildPipeline';
import { buildTemplateScene } from '../src/core/projectFs';
import { createDefaultGameUiCanvas } from '../src/core/uiCanvasSystem';

describe('buildPipeline', () => {
  it('builds standalone HTML5, PWA, and Desktop Tauri artifact bundles cleanly', () => {
    const scene = buildTemplateScene('physics-sandbox', 'RaceArena');
    const ui = createDefaultGameUiCanvas();

    const webCfg = createDefaultBuildConfig('Lumina GP');
    const webBundle = buildProjectBundle(webCfg, scene, ui, {});
    expect(webBundle.files.some((f) => f.name === 'index.html')).toBe(true);
    const html = webBundle.files.find((f) => f.name === 'index.html')!.content;
    expect(html).toContain('Lumina GP');
    expect(html).toContain('RaceArena');

    const pwaBundle = buildProjectBundle({ ...webCfg, target: 'mobile-pwa' }, scene, ui, {});
    expect(pwaBundle.files.some((f) => f.name === 'manifest.webmanifest')).toBe(true);

    const desktopBundle = buildProjectBundle(
      { ...webCfg, target: 'desktop-tauri' },
      scene,
      ui,
      {}
    );
    expect(desktopBundle.files.some((f) => f.name === 'tauri.conf.json')).toBe(true);
  });
});
