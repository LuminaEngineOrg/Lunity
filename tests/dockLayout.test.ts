import { describe, expect, it } from 'vitest';
import {
  ALL_DOCK_PANELS,
  closeTab,
  createPresetLayout,
  findGroupByPanel,
  listOpenPanels,
  moveTabToGroup,
  openOrFocusTab,
  resizeSplit,
} from '../src/core/dockLayout';
import type { LayoutPresetId } from '../src/core/types';

describe('dockLayout', () => {
  it('all 4 layout presets contain every core IDE panel', () => {
    const presets: LayoutPresetId[] = ['default', '2x3', 'wide', 'tall'];
    for (const preset of presets) {
      const tree = createPresetLayout(preset);
      const panels = listOpenPanels(tree).sort();
      expect(panels).toEqual([...ALL_DOCK_PANELS].sort());
    }
  });

  it('closes and reopens a panel cleanly while refusing to close the last panel', () => {
    let tree = createPresetLayout('default');
    tree = closeTab(tree, 'console');
    expect(listOpenPanels(tree)).not.toContain('console');

    tree = openOrFocusTab(tree, 'console');
    expect(listOpenPanels(tree)).toContain('console');

    // Attempt to close all panels: at least 1 must remain
    for (const panel of ALL_DOCK_PANELS) {
      tree = closeTab(tree, panel);
    }
    expect(listOpenPanels(tree).length).toBe(1);
  });

  it('moves tabs across groups and splits on edge drop zones', () => {
    const base = createPresetLayout('default');
    const inspectorGroup = findGroupByPanel(base, 'inspector');
    expect(inspectorGroup).not.toBeNull();

    const merged = moveTabToGroup(base, 'console', inspectorGroup!.id, 'center');
    const newInspectorGroup = findGroupByPanel(merged, 'console');
    expect(newInspectorGroup?.tabs).toContain('inspector');
    expect(newInspectorGroup?.tabs).toContain('console');

    const split = moveTabToGroup(merged, 'console', newInspectorGroup!.id, 'bottom');
    const consoleGroup = findGroupByPanel(split, 'console');
    expect(consoleGroup?.tabs).toEqual(['console']);
  });

  it('resizes split ratios with minimum size clamping', () => {
    const base = createPresetLayout('default');
    const resized = resizeSplit(base, 'root-default', 0, -10);
    expect(resized.type).toBe('split');
    if (resized.type === 'split') {
      expect(Math.round(resized.sizes[0])).toBe(60);
      expect(Math.round(resized.sizes[1])).toBe(40);
    }
  });
});

