import { describe, expect, it } from 'vitest';
import {
  computeWidgetAnchorStyle,
  createDefaultGameUiCanvas,
  createWidgetTemplate,
} from '../src/core/uiCanvasSystem';

describe('uiCanvasSystem', () => {
  it('builds default HUD widgets and computes anchor CSS positioning', () => {
    const doc = createDefaultGameUiCanvas();
    expect(doc.format).toBe('luui');
    expect(doc.widgets.length).toBeGreaterThanOrEqual(3);

    const speedo = doc.widgets.find((w) => w.kind === 'speedometer')!;
    const css = computeWidgetAnchorStyle(speedo);
    expect(css.right).toBe(14);
    expect(css.bottom).toBe(14);

    const btn = createWidgetTemplate('button');
    expect(btn.eventBinding).toBe('ui:onClick');
  });
});
