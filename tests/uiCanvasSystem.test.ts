import { describe, expect, it } from 'vitest';
import {
  computeWidgetAnchorStyle,
  computeWidgetRect,
  createDefaultGameUiCanvas,
  createWidgetTemplate,
  UICanvas,
} from '../src/core/uiCanvasSystem';

describe('uiCanvasSystem', () => {
  it('builds default HUD widgets and computes canvas & anchor positioning', () => {
    const doc = createDefaultGameUiCanvas();
    expect(doc.format).toBe('luui');
    expect(doc.widgets.length).toBeGreaterThanOrEqual(3);

    const speedo = doc.widgets.find((w) => w.kind === 'speedometer')!;
    const css = computeWidgetAnchorStyle(speedo);
    expect(css.right).toBe(14);
    expect(css.bottom).toBe(14);

    const rect = computeWidgetRect(speedo, 1280, 720);
    expect(rect.x).toBe(1280 - speedo.width - 14);
    expect(rect.y).toBe(720 - speedo.height - 14);

    const btn = createWidgetTemplate('button');
    expect(btn.eventBinding).toBe('ui:onClick');
  });

  it('loads .luui document into LuminaEngine UICanvas and hit-tests pause button', () => {
    const doc = createDefaultGameUiCanvas();
    const ui = new UICanvas(null, { width: 800, height: 600, enableWebGLComposite: false });
    ui.loadDocument(doc);

    // Pause button is bottom-left: x = 14..110, y = 600 - 28 - 14 = 558..586
    const hit = ui.hitTest(40, 570, true);
    expect(hit).not.toBeNull();
    expect(hit?.id).toBe('ui-pause-btn');

    const down = ui.handlePointerDown(40, 570, 0);
    const up = ui.handlePointerUp(40, 570, 0);
    expect(down.consumed).toBe(true);
    expect(up.signal).toBe('ui:togglePause');

    ui.dispose();
  });
});
