import type {
  DockDropZone,
  DockNode,
  DockPanelId,
  DockSplitNode,
  DockTabGroupNode,
  LayoutPresetId,
} from './types';

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

export const ALL_DOCK_PANELS: DockPanelId[] = [
  'scene',
  'game',
  'hierarchy',
  'inspector',
  'project',
  'console',
  'scripts',
];

export function createPresetLayout(preset: LayoutPresetId): DockNode {
  switch (preset) {
    case '2x3':
      return {
        type: 'split',
        id: 'root-2x3',
        direction: 'row',
        sizes: [52, 22, 26],
        children: [
          {
            type: 'split',
            id: 'col-views',
            direction: 'column',
            sizes: [54, 46],
            children: [
              { type: 'tabs', id: 'grp-scene', tabs: ['scene'], activeTab: 'scene' },
              { type: 'tabs', id: 'grp-game', tabs: ['game'], activeTab: 'game' },
            ],
          },
          {
            type: 'split',
            id: 'col-lists',
            direction: 'column',
            sizes: [50, 50],
            children: [
              { type: 'tabs', id: 'grp-hierarchy', tabs: ['hierarchy'], activeTab: 'hierarchy' },
              {
                type: 'tabs',
                id: 'grp-project',
                tabs: ['project', 'console', 'scripts'],
                activeTab: 'project',
              },
            ],
          },
          { type: 'tabs', id: 'grp-inspector', tabs: ['inspector'], activeTab: 'inspector' },
        ],
      };

    case 'wide':
      return {
        type: 'split',
        id: 'root-wide',
        direction: 'row',
        sizes: [74, 26],
        children: [
          {
            type: 'split',
            id: 'wide-left',
            direction: 'column',
            sizes: [68, 32],
            children: [
              {
                type: 'tabs',
                id: 'grp-viewport',
                tabs: ['scene', 'game'],
                activeTab: 'scene',
              },
              {
                type: 'split',
                id: 'wide-bottom',
                direction: 'row',
                sizes: [32, 68],
                children: [
                  {
                    type: 'tabs',
                    id: 'grp-hierarchy',
                    tabs: ['hierarchy'],
                    activeTab: 'hierarchy',
                  },
                  {
                    type: 'tabs',
                    id: 'grp-assets',
                    tabs: ['project', 'console', 'scripts'],
                    activeTab: 'project',
                  },
                ],
              },
            ],
          },
          { type: 'tabs', id: 'grp-inspector', tabs: ['inspector'], activeTab: 'inspector' },
        ],
      };

    case 'tall':
      return {
        type: 'split',
        id: 'root-tall',
        direction: 'row',
        sizes: [58, 20, 22],
        children: [
          {
            type: 'tabs',
            id: 'grp-viewport',
            tabs: ['scene', 'game'],
            activeTab: 'scene',
          },
          {
            type: 'split',
            id: 'tall-mid',
            direction: 'column',
            sizes: [45, 55],
            children: [
              { type: 'tabs', id: 'grp-hierarchy', tabs: ['hierarchy'], activeTab: 'hierarchy' },
              {
                type: 'tabs',
                id: 'grp-project',
                tabs: ['project', 'console', 'scripts'],
                activeTab: 'project',
              },
            ],
          },
          { type: 'tabs', id: 'grp-inspector', tabs: ['inspector'], activeTab: 'inspector' },
        ],
      };

    case 'default':
    default:
      return {
        type: 'split',
        id: 'root-default',
        direction: 'column',
        sizes: [70, 30],
        children: [
          {
            type: 'split',
            id: 'top-row',
            direction: 'row',
            sizes: [19, 57, 24],
            children: [
              { type: 'tabs', id: 'grp-hierarchy', tabs: ['hierarchy'], activeTab: 'hierarchy' },
              {
                type: 'tabs',
                id: 'grp-viewport',
                tabs: ['scene', 'game'],
                activeTab: 'scene',
              },
              { type: 'tabs', id: 'grp-inspector', tabs: ['inspector'], activeTab: 'inspector' },
            ],
          },
          {
            type: 'tabs',
            id: 'grp-bottom',
            tabs: ['project', 'console', 'scripts'],
            activeTab: 'project',
          },
        ],
      };
  }
}

export function normalizeTree(node: DockNode | null): DockNode | null {
  if (!node) return null;
  if (node.type === 'tabs') {
    if (node.tabs.length === 0) return null;
    const activeTab = node.tabs.includes(node.activeTab) ? node.activeTab : node.tabs[0];
    return { ...node, activeTab };
  }

  const nextChildren: DockNode[] = [];
  const nextSizes: number[] = [];

  for (let i = 0; i < node.children.length; i++) {
    const normalized = normalizeTree(node.children[i]);
    if (normalized) {
      nextChildren.push(normalized);
      nextSizes.push(node.sizes[i] ?? 50);
    }
  }

  if (nextChildren.length === 0) return null;
  if (nextChildren.length === 1) return nextChildren[0];

  const total = nextSizes.reduce((acc, s) => acc + s, 0) || 1;
  const scaledSizes = nextSizes.map((s) => (s / total) * 100);

  return {
    ...node,
    children: nextChildren,
    sizes: scaledSizes,
  };
}

export function findGroupByPanel(node: DockNode, panel: DockPanelId): DockTabGroupNode | null {
  if (node.type === 'tabs') {
    return node.tabs.includes(panel) ? node : null;
  }
  for (const child of node.children) {
    const found = findGroupByPanel(child, panel);
    if (found) return found;
  }
  return null;
}

export function listOpenPanels(node: DockNode): DockPanelId[] {
  if (node.type === 'tabs') return [...node.tabs];
  return node.children.flatMap(listOpenPanels);
}

export function setActiveTab(
  node: DockNode,
  groupId: string,
  panel: DockPanelId
): DockNode {
  if (node.type === 'tabs') {
    if (node.id === groupId && node.tabs.includes(panel)) {
      return { ...node, activeTab: panel };
    }
    return node;
  }
  return {
    ...node,
    children: node.children.map((c) => setActiveTab(c, groupId, panel)),
  };
}

export function removePanelFromTree(node: DockNode, panel: DockPanelId): DockNode | null {
  if (node.type === 'tabs') {
    const remaining = node.tabs.filter((t) => t !== panel);
    if (remaining.length === 0) return null;
    return {
      ...node,
      tabs: remaining,
      activeTab: remaining.includes(node.activeTab) ? node.activeTab : remaining[0],
    };
  }
  const updated: DockSplitNode = {
    ...node,
    children: node.children
      .map((c) => removePanelFromTree(c, panel))
      .filter((c): c is DockNode => c !== null),
  };
  return normalizeTree(updated);
}

export function closeTab(root: DockNode, panel: DockPanelId): DockNode {
  // Never allow closing the last remaining panel in the IDE
  const open = listOpenPanels(root);
  if (open.length <= 1) return root;
  return removePanelFromTree(root, panel) ?? root;
}

export function openOrFocusTab(root: DockNode, panel: DockPanelId): DockNode {
  const existing = findGroupByPanel(root, panel);
  if (existing) {
    return setActiveTab(root, existing.id, panel);
  }
  // Insert into the first tab group found
  let inserted = false;
  const insertRec = (node: DockNode): DockNode => {
    if (inserted) return node;
    if (node.type === 'tabs') {
      inserted = true;
      return {
        ...node,
        tabs: [...node.tabs, panel],
        activeTab: panel,
      };
    }
    return {
      ...node,
      children: node.children.map(insertRec),
    };
  };
  return insertRec(root);
}

export function moveTabToGroup(
  root: DockNode,
  panel: DockPanelId,
  targetGroupId: string,
  zone: DockDropZone
): DockNode {
  const sourceGroup = findGroupByPanel(root, panel);
  if (sourceGroup && sourceGroup.id === targetGroupId && sourceGroup.tabs.length === 1) {
    return root;
  }

  const stripped = removePanelFromTree(root, panel);
  if (!stripped) return root;

  const insertIntoTarget = (node: DockNode): DockNode => {
    if (node.type === 'tabs') {
      if (node.id !== targetGroupId) return node;
      if (zone === 'center') {
        const tabs = node.tabs.includes(panel) ? node.tabs : [...node.tabs, panel];
        return { ...node, tabs, activeTab: panel };
      }
      const newGroup: DockTabGroupNode = {
        type: 'tabs',
        id: nextId('grp'),
        tabs: [panel],
        activeTab: panel,
      };
      const direction: 'row' | 'column' =
        zone === 'left' || zone === 'right' ? 'row' : 'column';
      const first = zone === 'left' || zone === 'top';
      return {
        type: 'split',
        id: nextId('split'),
        direction,
        sizes: [50, 50],
        children: first ? [newGroup, node] : [node, newGroup],
      };
    }
    return {
      ...node,
      children: node.children.map(insertIntoTarget),
    };
  };

  return normalizeTree(insertIntoTarget(stripped)) ?? root;
}

export function resizeSplit(
  root: DockNode,
  splitId: string,
  index: number,
  deltaPercent: number
): DockNode {
  if (root.type === 'tabs') return root;
  if (root.id === splitId) {
    if (index < 0 || index >= root.sizes.length - 1) return root;
    const minSize = 10;
    const nextSizes = [...root.sizes];
    const combined = nextSizes[index] + nextSizes[index + 1];
    const desiredA = Math.min(
      combined - minSize,
      Math.max(minSize, nextSizes[index] + deltaPercent)
    );
    nextSizes[index] = desiredA;
    nextSizes[index + 1] = combined - desiredA;
    return { ...root, sizes: nextSizes };
  }
  return {
    ...root,
    children: root.children.map((child) =>
      resizeSplit(child, splitId, index, deltaPercent)
    ),
  };
}

export function reorderTabInGroup(
  root: DockNode,
  groupId: string,
  panel: DockPanelId,
  targetIndex: number
): DockNode {
  if (root.type === 'tabs') {
    if (root.id !== groupId || !root.tabs.includes(panel)) return root;
    const without = root.tabs.filter((t) => t !== panel);
    const clamped = Math.max(0, Math.min(without.length, targetIndex));
    without.splice(clamped, 0, panel);
    return { ...root, tabs: without, activeTab: panel };
  }
  return {
    ...root,
    children: root.children.map((c) => reorderTabInGroup(c, groupId, panel, targetIndex)),
  };
}

export function detachPanelFromTree(
  root: DockNode,
  panel: DockPanelId
): { tree: DockNode; detached: boolean } {
  const open = listOpenPanels(root);
  if (!open.includes(panel) || open.length <= 1) {
    return { tree: root, detached: false };
  }
  const next = removePanelFromTree(root, panel);
  if (!next) return { tree: root, detached: false };
  return { tree: next, detached: true };
}

export function dockPanelIntoTree(
  root: DockNode,
  panel: DockPanelId,
  targetGroupId?: string,
  zone: DockDropZone = 'center'
): DockNode {
  if (findGroupByPanel(root, panel)) {
    if (targetGroupId) {
      return moveTabToGroup(root, panel, targetGroupId, zone);
    }
    return openOrFocusTab(root, panel);
  }
  if (!targetGroupId) {
    return openOrFocusTab(root, panel);
  }

  let inserted = false;
  const insertIntoTarget = (node: DockNode): DockNode => {
    if (node.type === 'tabs') {
      if (node.id !== targetGroupId) return node;
      inserted = true;
      if (zone === 'center') {
        return { ...node, tabs: [...node.tabs, panel], activeTab: panel };
      }
      const newGroup: DockTabGroupNode = {
        type: 'tabs',
        id: nextId('grp'),
        tabs: [panel],
        activeTab: panel,
      };
      const direction: 'row' | 'column' =
        zone === 'left' || zone === 'right' ? 'row' : 'column';
      const first = zone === 'left' || zone === 'top';
      return {
        type: 'split',
        id: nextId('split'),
        direction,
        sizes: [50, 50],
        children: first ? [newGroup, node] : [node, newGroup],
      };
    }
    return {
      ...node,
      children: node.children.map(insertIntoTarget),
    };
  };

  const next = normalizeTree(insertIntoTarget(root));
  if (!inserted || !next) {
    return openOrFocusTab(root, panel);
  }
  return next;
}
