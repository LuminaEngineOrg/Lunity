import { describe, expect, it } from 'vitest';
import {
  ALL_DOCK_PANELS,
  closeTab,
  createPresetLayout,
  detachPanelFromTree,
  dockPanelIntoTree,
  findGroupByPanel,
  listOpenPanels,
  moveTabToGroup,
  openOrFocusTab,
  reorderTabInGroup,
  resizeSplit,
} from '../src/core/dockLayout';
import type { LayoutPresetId } from '../src/core/types';
import { useEditorStore } from '../src/store/useEditorStore';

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

  it('reorders tabs within a group, detaches panels safely, and redocks them to target zones', () => {
    const base = createPresetLayout('default');
    const bottomGrp = findGroupByPanel(base, 'project')!;
    expect(bottomGrp.tabs).toEqual(['project', 'console', 'scripts']);

    const reordered = reorderTabInGroup(base, bottomGrp.id, 'scripts', 0);
    const updatedBottom = findGroupByPanel(reordered, 'scripts')!;
    expect(updatedBottom.tabs).toEqual(['scripts', 'project', 'console']);
    expect(updatedBottom.activeTab).toBe('scripts');

    // Detach Inspector panel
    const { tree: afterDetach, detached } = detachPanelFromTree(reordered, 'inspector');
    expect(detached).toBe(true);
    expect(listOpenPanels(afterDetach)).not.toContain('inspector');

    // Redock Inspector on the right of Scene viewport
    const sceneGrp = findGroupByPanel(afterDetach, 'scene')!;
    const redocked = dockPanelIntoTree(afterDetach, 'inspector', sceneGrp.id, 'right');
    expect(listOpenPanels(redocked)).toContain('inspector');
    expect(findGroupByPanel(redocked, 'inspector')?.tabs).toEqual(['inspector']);

    // Refuse detaching last remaining panel
    let single = afterDetach;
    for (const p of listOpenPanels(afterDetach)) {
      const r = detachPanelFromTree(single, p);
      single = r.tree;
    }
    expect(listOpenPanels(single).length).toBe(1);
    const lastPanel = listOpenPanels(single)[0];
    expect(detachPanelFromTree(single, lastPanel).detached).toBe(false);
  });

  it('supports detaching, floating fallback, and redocking through useEditorStore', async () => {
    useEditorStore.getState().applyLayoutPreset('default');
    await useEditorStore.getState().detachDockPanel('console', { preferFloating: true });

    const s1 = useEditorStore.getState();
    expect(s1.floatingPanels.some((f) => f.panelId === 'console')).toBe(true);
    expect(listOpenPanels(s1.dockTree)).not.toContain('console');

    s1.redockPanel('console');
    const s2 = useEditorStore.getState();
    expect(s2.floatingPanels.some((f) => f.panelId === 'console')).toBe(false);
    expect(listOpenPanels(s2.dockTree)).toContain('console');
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

