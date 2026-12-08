import { create } from 'zustand';
import { VERSION as LUMINA_ENGINE_VERSION } from '@lumina-engine/core';
import {
  closeTab,
  createPresetLayout,
  moveTabToGroup,
  openOrFocusTab,
  resizeSplit,
  setActiveTab,
} from '../core/dockLayout';
import { CommandHistory, type HistorySnapshot } from '../core/history';
import { buildTemplateScene, ProjectFS } from '../core/projectFs';
import type {
  CameraProjection,
  OrientationPreset,
  PivotMode,
  ShadingMode,
  TransformSpace,
  ViewportTool,
} from '../core/viewportMath';
import type {
  ConsoleLogEntry,
  ConsoleLogLevel,
  DockDropZone,
  DockNode,
  DockPanelId,
  EditorSettings,
  FsEntry,
  LanguageCode,
  LayoutPresetId,
  LunityProjectManifest,
  LunitySceneDocument,
  ProjectTemplateId,
  RecentProjectRecord,
  SceneNodeData,
  ThemeMode,
} from '../core/types';

const SETTINGS_KEY = 'lunity.settings.v1';
const RECENTS_KEY = 'lunity.recents.v1';
const LAYOUT_KEY = 'lunity.layout.v1';

const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  language: 'ru',
  lubenchPath: '',
  luminaHubPath: '',
  liveLinkUrl: 'ws://127.0.0.1:47822',
  autoSaveEnabled: true,
  autoSaveIntervalSec: 120,
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

const commandHistory = new CommandHistory(120);

interface EditorState {
  engineVersion: string;
  settings: EditorSettings;
  settingsOpen: boolean;

  // Project Hub & Active Project
  hubOpen: boolean;
  recentProjects: RecentProjectRecord[];
  activeProject: LunityProjectManifest | null;
  projectRootPath: string | null;
  projectStorageMode: 'native' | 'virtual';
  projectEntries: FsEntry[];
  activeScenePath: string;
  scene: LunitySceneDocument;
  sceneDirty: boolean;
  selectedNodeIds: string[];

  // Dock Workspace
  layoutPreset: LayoutPresetId;
  dockTree: DockNode;
  focusedPanel: DockPanelId;
  maximizedPanel: DockPanelId | null;

  // Stage 1 — Scene Viewport State
  viewport: {
    tool: ViewportTool;
    space: TransformSpace;
    pivotMode: PivotMode;
    shadingMode: ShadingMode;
    projection: CameraProjection;
    showGrid: boolean;
    showGizmos: boolean;
    snapEnabled: boolean;
    gridSnap: number;
    angleSnap: number;
    scaleSnap: number;
    surfaceSnap: boolean;
    vertexSnapActive: boolean;
    flySpeed: number;
    focusToken: number;
    orientationRequest: { preset: OrientationPreset; token: number } | null;
  };

  // Undo / Redo
  history: HistorySnapshot;

  // Console
  logs: ConsoleLogEntry[];

  // Actions — Settings & UI
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: LanguageCode) => void;
  updateSettings: (patch: Partial<EditorSettings>) => void;
  setSettingsOpen: (open: boolean) => void;
  setHubOpen: (open: boolean) => void;

  // Actions — Docking
  applyLayoutPreset: (preset: LayoutPresetId) => void;
  selectDockTab: (groupId: string, panel: DockPanelId) => void;
  closeDockTab: (panel: DockPanelId) => void;
  openDockPanel: (panel: DockPanelId) => void;
  moveDockTab: (panel: DockPanelId, targetGroupId: string, zone: DockDropZone) => void;
  resizeDockSplit: (splitId: string, index: number, deltaPercent: number) => void;
  setFocusedPanel: (panel: DockPanelId) => void;
  toggleMaximizePanel: (panel?: DockPanelId) => void;

  // Actions — Project & Scene
  createProject: (rootPath: string, name: string, template: ProjectTemplateId) => Promise<void>;
  openProject: (rootPath: string) => Promise<void>;
  removeRecentProject: (id: string) => void;
  refreshProjectTree: () => Promise<void>;
  saveActiveScene: () => Promise<void>;

  // Actions — Scene Editing with Undo/Redo
  selectNode: (nodeId: string | null, additive?: boolean) => void;
  createSceneNode: (kind: 'empty' | 'box' | 'sphere' | 'light' | 'camera') => void;
  deleteSelectedNodes: () => void;
  renameNode: (nodeId: string, newName: string) => void;
  updateNodeTransform: (
    nodeId: string,
    axis: 'position' | 'rotation' | 'scale',
    value: [number, number, number]
  ) => void;
  setNodeTransformLive: (
    nodeId: string,
    transform: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    }
  ) => void;
  commitNodeTransform: (
    nodeId: string,
    before: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    },
    after: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    }
  ) => void;
  addComponentToSelected: (componentType: string) => void;

  // Actions — Scene Viewport
  setViewportPatch: (patch: Partial<EditorState['viewport']>) => void;
  requestFocusSelected: () => void;
  requestOrientationPreset: (preset: OrientationPreset) => void;

  // Actions — Undo / Redo & Console
  undo: () => void;
  redo: () => void;
  log: (level: ConsoleLogLevel, message: string, source?: string) => void;
  clearLogs: () => void;
}

const initialSettings: EditorSettings = {
  ...DEFAULT_SETTINGS,
  ...safeReadJson<Partial<EditorSettings>>(SETTINGS_KEY, {}),
};

const initialLayoutData = safeReadJson<{ preset: LayoutPresetId; tree: DockNode } | null>(
  LAYOUT_KEY,
  null
);

const initialRecents = safeReadJson<RecentProjectRecord[]>(RECENTS_KEY, []);

function cloneNode(node: SceneNodeData): SceneNodeData {
  return JSON.parse(JSON.stringify(node)) as SceneNodeData;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  engineVersion: LUMINA_ENGINE_VERSION || '2.0.0',
  settings: initialSettings,
  settingsOpen: false,

  hubOpen: true,
  recentProjects: initialRecents,
  activeProject: null,
  projectRootPath: null,
  projectStorageMode: 'virtual',
  projectEntries: [],
  activeScenePath: 'Scenes/Main.luscene',
  scene: buildTemplateScene('empty-3d', 'Main'),
  sceneDirty: false,
  selectedNodeIds: [],

  layoutPreset: initialLayoutData?.preset ?? 'default',
  dockTree: initialLayoutData?.tree ?? createPresetLayout('default'),
  focusedPanel: 'scene',
  maximizedPanel: null,

  viewport: {
    tool: 'move',
    space: 'world',
    pivotMode: 'pivot',
    shadingMode: 'shaded',
    projection: 'perspective',
    showGrid: true,
    showGizmos: true,
    snapEnabled: false,
    gridSnap: 0.5,
    angleSnap: 15,
    scaleSnap: 0.25,
    surfaceSnap: false,
    vertexSnapActive: false,
    flySpeed: 10,
    focusToken: 0,
    orientationRequest: null,
  },

  history: commandHistory.getSnapshot(),

  logs: [
    {
      id: 'boot-1',
      level: 'info',
      message: `Lunity v0.2.0 initialized · LuminaEngine v${LUMINA_ENGINE_VERSION || '2.0.0'} core attached`,
      source: 'Lunity.Core',
      timestamp: Date.now(),
      count: 1,
    },
  ],

  setTheme: (theme) => {
    const next = { ...get().settings, theme };
    safeWriteJson(SETTINGS_KEY, next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    set({ settings: next });
  },

  setLanguage: (language) => {
    const next = { ...get().settings, language };
    safeWriteJson(SETTINGS_KEY, next);
    set({ settings: next });
  },

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    safeWriteJson(SETTINGS_KEY, next);
    if (patch.theme && typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', patch.theme);
    }
    set({ settings: next });
  },

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setHubOpen: (open) => set({ hubOpen: open }),

  applyLayoutPreset: (preset) => {
    const tree = createPresetLayout(preset);
    safeWriteJson(LAYOUT_KEY, { preset, tree });
    set({ layoutPreset: preset, dockTree: tree, maximizedPanel: null });
    get().log('info', `Workspace layout switched to "${preset}"`, 'Lunity.Dock');
  },

  selectDockTab: (groupId, panel) => {
    const tree = setActiveTab(get().dockTree, groupId, panel);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({ dockTree: tree, focusedPanel: panel });
  },

  closeDockTab: (panel) => {
    const tree = closeTab(get().dockTree, panel);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({
      dockTree: tree,
      maximizedPanel: get().maximizedPanel === panel ? null : get().maximizedPanel,
    });
  },

  openDockPanel: (panel) => {
    const tree = openOrFocusTab(get().dockTree, panel);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({ dockTree: tree, focusedPanel: panel });
  },

  moveDockTab: (panel, targetGroupId, zone) => {
    const tree = moveTabToGroup(get().dockTree, panel, targetGroupId, zone);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({ dockTree: tree, focusedPanel: panel });
  },

  resizeDockSplit: (splitId, index, deltaPercent) => {
    const tree = resizeSplit(get().dockTree, splitId, index, deltaPercent);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({ dockTree: tree });
  },

  setFocusedPanel: (panel) => set({ focusedPanel: panel }),

  toggleMaximizePanel: (panel) => {
    const target = panel ?? get().focusedPanel;
    set((s) => ({
      maximizedPanel: s.maximizedPanel === target ? null : target,
    }));
  },

  createProject: async (rootPath, name, template) => {
    const trimmed = name.trim() || 'Untitled Lunity Game';
    const res = await ProjectFS.createProject(
      rootPath,
      trimmed,
      template,
      get().engineVersion
    );
    const sceneRaw = await ProjectFS.readFile(res.rootPath, res.manifest.defaultScene);
    const scene = JSON.parse(sceneRaw) as LunitySceneDocument;

    const record: RecentProjectRecord = {
      id: res.manifest.id,
      name: res.manifest.name,
      rootPath: res.rootPath,
      template: res.manifest.template,
      engineVersion: res.manifest.engineVersion,
      lastOpenedAt: new Date().toISOString(),
      storageMode: res.storageMode,
    };
    const nextRecents = [
      record,
      ...get().recentProjects.filter((r) => r.rootPath !== res.rootPath),
    ].slice(0, 12);
    safeWriteJson(RECENTS_KEY, nextRecents);

    commandHistory.clear();
    set({
      hubOpen: false,
      activeProject: res.manifest,
      projectRootPath: res.rootPath,
      projectStorageMode: res.storageMode,
      projectEntries: res.entries,
      activeScenePath: res.manifest.defaultScene,
      scene,
      sceneDirty: false,
      selectedNodeIds: scene.nodes[0] ? [scene.nodes[0].id] : [],
      recentProjects: nextRecents,
      history: commandHistory.getSnapshot(),
    });
    get().log(
      'info',
      `Created project "${res.manifest.name}" (${template}) at ${res.rootPath}`,
      'Lunity.Project'
    );
  },

  openProject: async (rootPath) => {
    const res = await ProjectFS.openProject(rootPath);
    let scene: LunitySceneDocument;
    try {
      const sceneRaw = await ProjectFS.readFile(res.rootPath, res.manifest.defaultScene);
      scene = JSON.parse(sceneRaw) as LunitySceneDocument;
    } catch {
      scene = buildTemplateScene(res.manifest.template, 'Main');
    }

    const record: RecentProjectRecord = {
      id: res.manifest.id,
      name: res.manifest.name,
      rootPath: res.rootPath,
      template: res.manifest.template,
      engineVersion: res.manifest.engineVersion,
      lastOpenedAt: new Date().toISOString(),
      storageMode: res.storageMode,
    };
    const nextRecents = [
      record,
      ...get().recentProjects.filter((r) => r.rootPath !== res.rootPath),
    ].slice(0, 12);
    safeWriteJson(RECENTS_KEY, nextRecents);

    commandHistory.clear();
    set({
      hubOpen: false,
      activeProject: res.manifest,
      projectRootPath: res.rootPath,
      projectStorageMode: res.storageMode,
      projectEntries: res.entries,
      activeScenePath: res.manifest.defaultScene,
      scene,
      sceneDirty: false,
      selectedNodeIds: scene.nodes[0] ? [scene.nodes[0].id] : [],
      recentProjects: nextRecents,
      history: commandHistory.getSnapshot(),
    });
    get().log('info', `Opened project "${res.manifest.name}"`, 'Lunity.Project');
  },

  removeRecentProject: (id) => {
    const nextRecents = get().recentProjects.filter((r) => r.id !== id);
    safeWriteJson(RECENTS_KEY, nextRecents);
    set({ recentProjects: nextRecents });
  },

  refreshProjectTree: async () => {
    const root = get().projectRootPath;
    if (!root) return;
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Refreshed project assets (${entries.length} entries)`, 'Lunity.Assets');
  },

  saveActiveScene: async () => {
    const root = get().projectRootPath;
    const scenePath = get().activeScenePath;
    if (!root) return;
    await ProjectFS.writeFile(root, scenePath, JSON.stringify(get().scene, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ sceneDirty: false, projectEntries: entries });
    get().log('info', `Saved scene to ${scenePath}`, 'Lunity.Scene');
  },

  selectNode: (nodeId, additive = false) => {
    if (!nodeId) {
      set({ selectedNodeIds: [] });
      return;
    }
    if (!additive) {
      set({ selectedNodeIds: [nodeId] });
      return;
    }
    const current = get().selectedNodeIds;
    if (current.includes(nodeId)) {
      set({ selectedNodeIds: current.filter((id) => id !== nodeId) });
    } else {
      set({ selectedNodeIds: [...current, nodeId] });
    }
  },

  createSceneNode: (kind) => {
    const count = get().scene.nodes.length + 1;
    const id = `node-${kind}-${Date.now().toString(36)}-${count}`;
    const baseName =
      kind === 'empty'
        ? `GameObject (${count})`
        : kind === 'box'
          ? `Cube (${count})`
          : kind === 'sphere'
            ? `Sphere (${count})`
            : kind === 'light'
              ? `Directional Light (${count})`
              : `Camera (${count})`;

    const newNode: SceneNodeData = {
      id,
      name: baseName,
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: kind === 'camera' ? 'MainCamera' : 'Untagged',
      layer: 0,
      staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
      transform: {
        position: kind === 'light' ? [4, 8, 4] : [0, 1, 0],
        rotation: kind === 'light' ? [-45, 30, 0] : [0, 0, 0],
        scale: [1, 1, 1],
      },
      primitive: kind === 'box' || kind === 'sphere' ? kind : null,
      material:
        kind === 'box' || kind === 'sphere'
          ? {
              color: kind === 'box' ? '#4f8cff' : '#3ddc97',
              roughness: 0.45,
              metalness: 0.15,
              emissive: '#000000',
              emissiveIntensity: 0,
              wireframe: false,
            }
          : undefined,
      light:
        kind === 'light'
          ? { kind: 'directional', color: '#ffffff', intensity: 1.8, castShadow: true }
          : undefined,
      camera:
        kind === 'camera'
          ? { fov: 60, near: 0.1, far: 1000, isMain: false, clearColor: '#141923' }
          : undefined,
      components:
        kind === 'camera'
          ? [
              {
                id: `cmp-${id}`,
                type: 'CameraComponent',
                enabled: true,
                props: { fov: 60, near: 0.1, far: 1000 },
              },
            ]
          : [],
    };

    const prevSelection = [...get().selectedNodeIds];
    commandHistory.execute({
      label: `Create ${baseName}`,
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: [...s.scene.nodes, cloneNode(newNode)] },
          selectedNodeIds: [newNode.id],
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: s.scene.nodes.filter((n) => n.id !== newNode.id) },
          selectedNodeIds: prevSelection,
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Created GameObject "${baseName}"`, 'Lunity.Scene');
  },

  deleteSelectedNodes: () => {
    const ids = new Set(get().selectedNodeIds);
    if (ids.size === 0) return;
    const prevNodes = get().scene.nodes.map(cloneNode);
    const prevSelection = [...get().selectedNodeIds];
    commandHistory.execute({
      label: `Delete ${ids.size} object(s)`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.filter((n) => !ids.has(n.id)),
          },
          selectedNodeIds: [],
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: prevNodes.map(cloneNode) },
          selectedNodeIds: prevSelection,
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  renameNode: (nodeId, newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const target = get().scene.nodes.find((n) => n.id === nodeId);
    if (!target || target.name === trimmed) return;
    const oldName = target.name;

    commandHistory.execute({
      label: `Rename "${oldName}" → "${trimmed}"`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) => (n.id === nodeId ? { ...n, name: trimmed } : n)),
          },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) => (n.id === nodeId ? { ...n, name: oldName } : n)),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  updateNodeTransform: (nodeId, axis, value) => {
    const target = get().scene.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const prevVal: [number, number, number] = [...target.transform[axis]];
    const nextVal: [number, number, number] = [...value];

    commandHistory.execute({
      label: `Transform ${axis} (${target.name})`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? { ...n, transform: { ...n.transform, [axis]: [...nextVal] } }
                : n
            ),
          },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? { ...n, transform: { ...n.transform, [axis]: [...prevVal] } }
                : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  setNodeTransformLive: (nodeId, transform) => {
    set((s) => ({
      scene: {
        ...s.scene,
        nodes: s.scene.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                transform: {
                  position: [...transform.position],
                  rotation: [...transform.rotation],
                  scale: [...transform.scale],
                },
              }
            : n
        ),
      },
      sceneDirty: true,
    }));
  },

  commitNodeTransform: (nodeId, before, after) => {
    const target = get().scene.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const same =
      JSON.stringify(before.position) === JSON.stringify(after.position) &&
      JSON.stringify(before.rotation) === JSON.stringify(after.rotation) &&
      JSON.stringify(before.scale) === JSON.stringify(after.scale);
    if (same) return;

    const prevSnap = {
      position: [...before.position] as [number, number, number],
      rotation: [...before.rotation] as [number, number, number],
      scale: [...before.scale] as [number, number, number],
    };
    const nextSnap = {
      position: [...after.position] as [number, number, number],
      rotation: [...after.rotation] as [number, number, number],
      scale: [...after.scale] as [number, number, number],
    };

    commandHistory.execute({
      label: `Transform ${target.name}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    transform: {
                      position: [...nextSnap.position],
                      rotation: [...nextSnap.rotation],
                      scale: [...nextSnap.scale],
                    },
                  }
                : n
            ),
          },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    transform: {
                      position: [...prevSnap.position],
                      rotation: [...prevSnap.rotation],
                      scale: [...prevSnap.scale],
                    },
                  }
                : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  setViewportPatch: (patch) => {
    set((s) => ({ viewport: { ...s.viewport, ...patch } }));
  },

  requestFocusSelected: () => {
    set((s) => ({ viewport: { ...s.viewport, focusToken: s.viewport.focusToken + 1 } }));
  },

  requestOrientationPreset: (preset) => {
    set((s) => ({
      viewport: {
        ...s.viewport,
        orientationRequest: { preset, token: Date.now() },
      },
    }));
  },

  addComponentToSelected: (componentType) => {
    const selectedId = get().selectedNodeIds[0];
    if (!selectedId) {
      get().log('warn', 'Select a GameObject before adding a component.', 'Lunity.Inspector');
      return;
    }
    const target = get().scene.nodes.find((n) => n.id === selectedId);
    if (!target) return;
    const newComp = {
      id: `cmp-${Date.now().toString(36)}`,
      type: componentType,
      enabled: true,
      props:
        componentType === 'BoxCollider'
          ? { size: [1, 1, 1], isTrigger: false }
          : componentType === 'RigidBody'
            ? { mass: 1, useGravity: true, isKinematic: false }
            : componentType === 'CameraComponent'
              ? { fov: 60, near: 0.1, far: 1000, isMain: false }
              : {},
    };

    commandHistory.execute({
      label: `Add ${componentType} to ${target.name}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === selectedId ? { ...n, components: [...n.components, newComp] } : n
            ),
          },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === selectedId
                ? { ...n, components: n.components.filter((c) => c.id !== newComp.id) }
                : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Added ${componentType} to "${target.name}"`, 'Lunity.Inspector');
  },

  undo: () => {
    const cmd = commandHistory.undo();
    if (!cmd) return;
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Undo: ${cmd.label}`, 'Lunity.History');
  },

  redo: () => {
    const cmd = commandHistory.redo();
    if (!cmd) return;
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Redo: ${cmd.label}`, 'Lunity.History');
  },

  log: (level, message, source = 'Lunity') => {
    set((s) => {
      const last = s.logs[s.logs.length - 1];
      if (last && last.level === level && last.message === message && last.source === source) {
        const updated = [...s.logs];
        updated[updated.length - 1] = {
          ...last,
          count: last.count + 1,
          timestamp: Date.now(),
        };
        return { logs: updated };
      }
      return {
        logs: [
          ...s.logs.slice(-499),
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            level,
            message,
            source,
            timestamp: Date.now(),
            count: 1,
          },
        ],
      };
    });
  },

  clearLogs: () => set({ logs: [] }),
}));
