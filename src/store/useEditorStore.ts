import { create } from 'zustand';
import { VERSION as LUMINA_ENGINE_VERSION } from '@lumina-engine/core';
import {
  closeTab,
  createPresetLayout,
  detachPanelFromTree,
  dockPanelIntoTree,
  moveTabToGroup,
  openOrFocusTab,
  reorderTabInGroup,
  resizeSplit,
  setActiveTab,
} from '../core/dockLayout';
import {
  closeDetachedWindow,
  focusDetachedWindow,
  getDefaultPanelWindowSize,
  openDetachedWindow,
} from '../core/windowSync';
import { CommandHistory, type HistorySnapshot } from '../core/history';
import { createDefaultComponentProps, DEFAULT_TAGS } from '../core/componentRegistry';
import {
  applyLiveLinkPayloadToScene,
  LunityLiveLinkConnection,
  type LiveLinkHistoryEntry,
  type LiveLinkPayload,
  type LiveLinkStatus,
} from '../core/liveLinkManager';
import type { AspectPresetId, PlayState } from '../core/playModeRuntime';
import {
  classifyAssetKind,
  createAssetMeta,
  parseLuBenchAssetToNodes,
  parseLuShaderJson,
} from '../core/luBenchBridge';
import {
  applyInstanceToPrefabFile,
  createPrefabFromSubtree,
  instantiatePrefabFile,
  propagatePrefabToSceneNodes,
  revertInstanceNodeToSource,
  unpackPrefabSubtree,
  type LunityPrefabFile,
} from '../core/prefabSystem';
import {
  createDefaultGameUiCanvas,
  type GameUiCanvasDoc,
} from '../core/uiCanvasSystem';
import { buildVfxSceneNode, type VfxEmitterConfig } from '../core/vfxStudio';
import type { BuildArtifactBundle } from '../core/buildPipeline';
import {
  createDefaultAudioMixer,
  type AudioMixerState,
  type ProceduralSoundSpec,
} from '../core/audioMixer';
import {
  createDefaultAnimationClip,
  createDefaultAnimatorMachine,
  type AnimationClipDoc,
  type AnimatorMachineDoc,
} from '../core/animationSystem';
import {
  createDefaultInputMap,
  serializeInputMap,
  type LuInputMapDocument,
} from '../core/inputSystem';
import {
  applyEnvironmentPresetToState,
  createDefaultLightingState,
  type LightingEnvironmentState,
  type LuminaEnvPresetId,
  type PostProcessingSettings,
} from '../core/graphicsSettings';
import {
  createDefaultPhysicsSettings,
  toggleCollisionPair,
  type PhysicsProjectSettings,
} from '../core/physicsSettings';
import { buildTemplateScene, ProjectFS } from '../core/projectFs';
import {
  compileUserScript,
  type CompiledScriptRecord,
} from '../core/scriptRuntime';
import {
  collectSubtreeIds,
  duplicateNodesWithSubtrees,
  exportToLuminaSceneFile,
  importFromSceneFileJson,
  isDescendant,
} from '../core/sceneBridge';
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

const liveLinkClient = new LunityLiveLinkConnection(
  (status, info) => {
    useEditorStore.setState({ liveLinkStatus: status });
    if (info) {
      useEditorStore
        .getState()
        .log(status === 'error' ? 'warn' : 'info', info, 'Lunity.LiveLink');
    }
  },
  (payload) => {
    useEditorStore.getState().receiveLiveLinkPayload(payload);
  }
);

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
  customTags: string[];
  componentClipboard: { type: string; props: Record<string, unknown> } | null;

  // Dock Workspace
  layoutPreset: LayoutPresetId;
  dockTree: DockNode;
  focusedPanel: DockPanelId;
  maximizedPanel: DockPanelId | null;
  detachedPanels: DockPanelId[];
  floatingPanels: Array<{
    panelId: DockPanelId;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;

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

  // Stage 4 — LuBench Live Link State
  liveLinkStatus: LiveLinkStatus;
  liveLinkModalOpen: boolean;
  liveLinkHistory: LiveLinkHistoryEntry[];

  // Stage 5 — Play Mode, Game View & Console
  playState: PlayState;
  timeScale: number;
  playStepToken: number;
  playModeSnapshot: LunitySceneDocument | null;
  keepPlayModeChanges: boolean;
  gameView: {
    aspectPreset: AspectPresetId;
    maximizeOnPlay: boolean;
    muteAudio: boolean;
    showStats: boolean;
  };
  consolePrefs: {
    collapse: boolean;
    clearOnPlay: boolean;
    errorPause: boolean;
  };

  // Stage 6 — Prefabs, Variants & Isolation Mode
  prefabCache: Record<string, LunityPrefabFile>;
  prefabIsolation: {
    prefabPath: string;
    prefabName: string;
    basePrefabPath?: string;
    returnScene: LunitySceneDocument;
    returnScenePath: string;
    returnSelection: string[];
  } | null;

  // Stage 7 — Built-in Script Editor & Hot-Reload Registry
  activeScriptPath: string | null;
  scriptDrafts: Record<string, string>;
  compiledScripts: Record<string, CompiledScriptRecord>;

  // Stage 8 — Physics Settings, Collision Matrix & Debugger
  physicsSettings: PhysicsProjectSettings;
  physicsModalOpen: boolean;

  // Stage 9 — Lighting, Environment & Post-Processing
  lightingState: LightingEnvironmentState;
  lightingModalOpen: boolean;

  // Stage 10 — Input System & TouchControls
  inputMap: LuInputMapDocument;
  inputModalOpen: boolean;

  // Stage 11 — Animation Editor, State Machine & Timeline
  animationClip: AnimationClipDoc;
  animatorMachine: AnimatorMachineDoc;
  animationModalOpen: boolean;

  // Stage 12 — Audio Studio & Mixer
  audioMixer: AudioMixerState;
  audioModalOpen: boolean;

  // Stage 13 — VFX & Particle System Studio
  vfxModalOpen: boolean;

  // Stage 14 — Terrain & Level Design Tools
  terrainModalOpen: boolean;

  // Stage 15 — Game UI Canvas / HUD Designer
  gameUiCanvas: GameUiCanvasDoc;
  uiDesignerModalOpen: boolean;

  // Stage 16 — AI NavMesh & Visual Scripting
  aiModalOpen: boolean;

  // Stage 17 — Performance Profiler & Multi-Scene
  profilerModalOpen: boolean;

  // Stage 18 — Build Pipeline
  buildModalOpen: boolean;

  // Stage 19 — Plugins, AI MCP Server & Health
  ecosystemModalOpen: boolean;

  // Stage 20 — Demo Projects, Docs & Shortcuts
  helpModalOpen: boolean;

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
  reorderDockTab: (groupId: string, panel: DockPanelId, targetIndex: number) => void;
  detachDockPanel: (
    panel: DockPanelId,
    opts?: { title?: string; screenX?: number; screenY?: number; clientX?: number; clientY?: number; width?: number; height?: number; preferFloating?: boolean }
  ) => Promise<void>;
  redockPanel: (panel: DockPanelId, targetGroupId?: string, zone?: DockDropZone) => void;
  redockAllPanels: () => void;
  updateFloatingPanel: (
    panel: DockPanelId,
    patch: Partial<{ x: number; y: number; width: number; height: number }>
  ) => void;
  resizeDockSplit: (splitId: string, index: number, deltaPercent: number) => void;
  setFocusedPanel: (panel: DockPanelId) => void;
  toggleMaximizePanel: (panel?: DockPanelId) => void;

  // Actions — Project & Scene
  createProject: (rootPath: string, name: string, template: ProjectTemplateId) => Promise<void>;
  openProject: (rootPath: string) => Promise<void>;
  removeRecentProject: (id: string) => void;
  refreshProjectTree: () => Promise<void>;
  saveActiveScene: () => Promise<void>;
  loadSceneFile: (relPath: string) => Promise<void>;
  importAssetsToProject: (
    files: Array<{ name: string; content: string }>,
    targetFolder: string
  ) => Promise<void>;
  instantiateAssetInScene: (
    relPath: string,
    spawnPosition?: [number, number, number]
  ) => Promise<void>;
  applyShaderAssetToNode: (relPath: string, nodeId: string) => Promise<void>;
  deleteProjectAsset: (relPath: string) => Promise<void>;

  // Actions — Scene Editing with Undo/Redo
  selectNode: (nodeId: string | null, additive?: boolean) => void;
  selectNodeRange: (orderedIds: string[], targetId: string) => void;
  createSceneNode: (
    kind:
      | 'empty'
      | 'box'
      | 'sphere'
      | 'capsule'
      | 'cylinder'
      | 'cone'
      | 'plane'
      | 'torus'
      | 'light'
      | 'point-light'
      | 'spot-light'
      | 'camera'
      | 'audio',
    parentId?: string | null
  ) => void;
  duplicateSelectedNodes: () => void;
  deleteSelectedNodes: () => void;
  reparentNode: (nodeId: string, newParentId: string | null) => void;
  renameNode: (nodeId: string, newName: string) => void;
  updateNodePatch: (
    nodeId: string,
    patch: Partial<SceneNodeData>,
    label?: string
  ) => void;
  updateSelectedNodesPatch: (patch: Partial<SceneNodeData>, label?: string) => void;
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
  toggleComponentEnabled: (nodeId: string, componentId: string) => void;
  updateComponentProp: (
    nodeId: string,
    componentId: string,
    key: string,
    value: unknown
  ) => void;
  removeComponent: (nodeId: string, componentId: string) => void;
  moveComponentOrder: (nodeId: string, componentId: string, dir: -1 | 1) => void;
  copyComponent: (nodeId: string, componentId: string) => void;
  pasteComponentToSelected: () => void;
  addCustomTag: (tag: string) => void;

  // Actions — Scene Viewport
  setViewportPatch: (patch: Partial<EditorState['viewport']>) => void;
  requestFocusSelected: () => void;
  requestOrientationPreset: (preset: OrientationPreset) => void;

  // Actions — LuBench Live Link
  setLiveLinkModalOpen: (open: boolean) => void;
  connectLiveLink: () => void;
  disconnectLiveLink: () => void;
  receiveLiveLinkPayload: (payload: LiveLinkPayload) => void;
  revertLiveLinkEntry: (entryId: string) => void;
  bakeLiveLinkToDisk: (entryId: string) => Promise<void>;

  // Actions — Play Mode, Game View & Console
  startPlayMode: () => void;
  stopPlayMode: () => void;
  togglePausePlayMode: () => void;
  stepPlayMode: () => void;
  setTimeScale: (scale: number) => void;
  setKeepPlayModeChanges: (keep: boolean) => void;
  setGameViewPatch: (patch: Partial<EditorState['gameView']>) => void;
  setConsolePrefs: (patch: Partial<EditorState['consolePrefs']>) => void;

  // Actions — Stage 6 Prefabs & Variants
  createPrefabFromNode: (
    nodeId: string,
    targetFolder?: string,
    asVariant?: boolean
  ) => Promise<void>;
  openPrefabIsolation: (prefabPath: string) => Promise<void>;
  exitPrefabIsolation: (saveChanges?: boolean) => Promise<void>;
  applyPrefabOverrides: (nodeId: string) => Promise<void>;
  revertPrefabOverrides: (nodeId: string) => Promise<void>;
  unpackPrefabInstance: (nodeId: string) => void;
  ensurePrefabLoaded: (prefabPath: string) => Promise<LunityPrefabFile | null>;

  // Actions — Stage 7 Script Editor & Hot-Reload
  openScriptFile: (relPath: string) => Promise<void>;
  setScriptDraft: (relPath: string, source: string) => void;
  saveAndCompileScript: (relPath: string) => Promise<void>;
  createNewScript: (className: string, source: string) => Promise<void>;
  compileAllProjectScripts: () => Promise<void>;

  // Actions — Stage 8 Physics & Joint Rig
  setPhysicsModalOpen: (open: boolean) => void;
  updatePhysicsSettings: (patch: Partial<PhysicsProjectSettings>) => void;
  togglePhysicsLayerCollision: (layerA: number, layerB: number) => void;

  // Actions — Stage 9 Lighting & Post-Processing
  setLightingModalOpen: (open: boolean) => void;
  applyLightingPreset: (presetId: LuminaEnvPresetId) => void;
  updateLightingState: (patch: Partial<LightingEnvironmentState>) => void;
  updatePostProcessing: (patch: Partial<PostProcessingSettings>) => void;

  // Actions — Stage 10 Input System
  setInputModalOpen: (open: boolean) => void;
  updateInputMap: (doc: LuInputMapDocument) => void;
  saveInputMapToProject: () => Promise<void>;

  // Actions — Stage 11 Animation & State Machine
  setAnimationModalOpen: (open: boolean) => void;
  updateAnimationClip: (clip: AnimationClipDoc) => void;
  updateAnimatorMachine: (machine: AnimatorMachineDoc) => void;
  saveAnimationToProject: () => Promise<void>;

  // Actions — Stage 12 Audio Mixer & Synth
  setAudioModalOpen: (open: boolean) => void;
  updateAudioMixer: (mixer: AudioMixerState) => void;
  saveProceduralSoundToProject: (spec: ProceduralSoundSpec) => Promise<void>;

  // Actions — Stage 13 VFX Studio
  setVfxModalOpen: (open: boolean) => void;
  spawnVfxNode: (config: VfxEmitterConfig) => void;

  // Actions — Stage 14 Terrain & Level Design
  setTerrainModalOpen: (open: boolean) => void;
  appendSceneNodes: (nodes: SceneNodeData[], label?: string) => void;

  // Actions — Stage 15 Game UI / HUD Designer
  setUiDesignerModalOpen: (open: boolean) => void;
  updateGameUiCanvas: (doc: GameUiCanvasDoc) => void;
  saveGameUiToProject: () => Promise<void>;

  // Actions — Stage 16 AI & Visual Scripting
  setAiModalOpen: (open: boolean) => void;

  // Actions — Stage 17 Profiler & Multi-Scene
  setProfilerModalOpen: (open: boolean) => void;
  createNewSceneFile: (sceneName: string) => Promise<void>;
  markEnvironmentStaticBatched: () => void;

  // Actions — Stage 18 Build Pipeline
  setBuildModalOpen: (open: boolean) => void;
  exportBuildToProject: (bundle: BuildArtifactBundle) => Promise<void>;

  // Actions — Stage 19 Ecosystem, Plugins & MCP
  setEcosystemModalOpen: (open: boolean) => void;

  // Actions — Stage 20 Demo Projects & Docs
  setHelpModalOpen: (open: boolean) => void;
  loadDemoScene: (demoScene: LunitySceneDocument) => void;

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
  customTags: [...DEFAULT_TAGS],
  componentClipboard: null,

  layoutPreset: initialLayoutData?.preset ?? 'default',
  dockTree: initialLayoutData?.tree ?? createPresetLayout('default'),
  focusedPanel: 'scene',
  maximizedPanel: null,
  detachedPanels: [],
  floatingPanels: [],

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

  liveLinkStatus: 'disconnected',
  liveLinkModalOpen: false,
  liveLinkHistory: [],

  playState: 'edit',
  timeScale: 1.0,
  playStepToken: 0,
  playModeSnapshot: null,
  keepPlayModeChanges: false,
  gameView: {
    aspectPreset: 'free',
    maximizeOnPlay: false,
    muteAudio: false,
    showStats: true,
  },
  consolePrefs: {
    collapse: true,
    clearOnPlay: false,
    errorPause: true,
  },

  prefabCache: {},
  prefabIsolation: null,

  activeScriptPath: null,
  scriptDrafts: {},
  compiledScripts: {},

  physicsSettings: createDefaultPhysicsSettings(),
  physicsModalOpen: false,

  lightingState: createDefaultLightingState(),
  lightingModalOpen: false,

  inputMap: createDefaultInputMap(),
  inputModalOpen: false,

  animationClip: createDefaultAnimationClip(),
  animatorMachine: createDefaultAnimatorMachine(),
  animationModalOpen: false,

  audioMixer: createDefaultAudioMixer(),
  audioModalOpen: false,

  vfxModalOpen: false,
  terrainModalOpen: false,

  gameUiCanvas: createDefaultGameUiCanvas(),
  uiDesignerModalOpen: false,

  aiModalOpen: false,
  profilerModalOpen: false,
  buildModalOpen: false,
  ecosystemModalOpen: false,
  helpModalOpen: false,

  history: commandHistory.getSnapshot(),

  logs: [
    {
      id: 'boot-1',
      level: 'info',
      message: `Lunity v0.23.0 initialized · LuminaEngine v${LUMINA_ENGINE_VERSION || '2.0.0'} · Press Ctrl+Alt to exit Play Mode`,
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
    const prevDetached = get().detachedPanels;
    for (const p of prevDetached) {
      void closeDetachedWindow(p);
    }
    const tree = createPresetLayout(preset);
    safeWriteJson(LAYOUT_KEY, { preset, tree });
    set({
      layoutPreset: preset,
      dockTree: tree,
      maximizedPanel: null,
      detachedPanels: [],
      floatingPanels: [],
    });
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
    const state = get();
    if (state.detachedPanels.includes(panel)) {
      void focusDetachedWindow(panel, `Lunity — ${panel}`);
      set({ focusedPanel: panel });
      return;
    }
    if (state.floatingPanels.some((f) => f.panelId === panel)) {
      set({ focusedPanel: panel });
      return;
    }
    const tree = openOrFocusTab(state.dockTree, panel);
    safeWriteJson(LAYOUT_KEY, { preset: state.layoutPreset, tree });
    set({ dockTree: tree, focusedPanel: panel });
  },

  moveDockTab: (panel, targetGroupId, zone) => {
    const state = get();
    const wasFloating = state.floatingPanels.some((f) => f.panelId === panel);
    const wasDetached = state.detachedPanels.includes(panel);
    const tree =
      wasFloating || wasDetached
        ? dockPanelIntoTree(state.dockTree, panel, targetGroupId, zone)
        : moveTabToGroup(state.dockTree, panel, targetGroupId, zone);
    if (wasDetached) {
      void closeDetachedWindow(panel);
    }
    safeWriteJson(LAYOUT_KEY, { preset: state.layoutPreset, tree });
    set({
      dockTree: tree,
      focusedPanel: panel,
      floatingPanels: state.floatingPanels.filter((f) => f.panelId !== panel),
      detachedPanels: state.detachedPanels.filter((p) => p !== panel),
    });
  },

  reorderDockTab: (groupId, panel, targetIndex) => {
    const tree = reorderTabInGroup(get().dockTree, groupId, panel, targetIndex);
    safeWriteJson(LAYOUT_KEY, { preset: get().layoutPreset, tree });
    set({ dockTree: tree, focusedPanel: panel });
  },

  detachDockPanel: async (panel, opts = {}) => {
    const state = get();
    const alreadyFloating = state.floatingPanels.some((f) => f.panelId === panel);
    let nextTree = state.dockTree;

    if (!alreadyFloating && !state.detachedPanels.includes(panel)) {
      const res = detachPanelFromTree(state.dockTree, panel);
      if (!res.detached) {
        get().log('warn', 'Cannot detach the last remaining panel in the main window.', 'Lunity.Dock');
        return;
      }
      nextTree = res.tree;
    }

    const title = opts.title || `Lunity — ${panel}`;
    const defSize = getDefaultPanelWindowSize(panel);
    const mode = opts.preferFloating
      ? 'floating'
      : await openDetachedWindow(panel, {
          title,
          screenX: opts.screenX,
          screenY: opts.screenY,
          width: opts.width ?? defSize.width,
          height: opts.height ?? defSize.height,
        });

    if (mode === 'floating') {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
      const w = Math.min(opts.width ?? Math.min(defSize.width, 640), vw - 40);
      const h = Math.min(opts.height ?? Math.min(defSize.height, 460), vh - 80);
      const x = Math.max(12, Math.min(vw - w - 12, (opts.clientX ?? vw * 0.5) - w * 0.4));
      const y = Math.max(42, Math.min(vh - h - 32, (opts.clientY ?? vh * 0.4) - 18));

      set((s) => ({
        dockTree: nextTree,
        maximizedPanel: s.maximizedPanel === panel ? null : s.maximizedPanel,
        focusedPanel: panel,
        detachedPanels: s.detachedPanels.filter((p) => p !== panel),
        floatingPanels: [
          ...s.floatingPanels.filter((f) => f.panelId !== panel),
          { panelId: panel, x, y, width: w, height: h },
        ],
      }));
      get().log('info', `Detached panel "${panel}" into floating window`, 'Lunity.Dock');
      return;
    }

    set((s) => ({
      dockTree: nextTree,
      maximizedPanel: s.maximizedPanel === panel ? null : s.maximizedPanel,
      focusedPanel: panel,
      floatingPanels: s.floatingPanels.filter((f) => f.panelId !== panel),
      detachedPanels: s.detachedPanels.includes(panel)
        ? s.detachedPanels
        : [...s.detachedPanels, panel],
    }));
    get().log('info', `Detached panel "${panel}" into separate ${mode === 'tauri' ? 'OS' : 'browser'} window`, 'Lunity.Dock');
  },

  redockPanel: (panel, targetGroupId, zone = 'center') => {
    const state = get();
    const isDetached = state.detachedPanels.includes(panel);
    const isFloating = state.floatingPanels.some((f) => f.panelId === panel);
    if (!isDetached && !isFloating) return;

    if (isDetached) {
      void closeDetachedWindow(panel);
    }

    const tree = dockPanelIntoTree(state.dockTree, panel, targetGroupId, zone);
    safeWriteJson(LAYOUT_KEY, { preset: state.layoutPreset, tree });
    set({
      dockTree: tree,
      focusedPanel: panel,
      detachedPanels: state.detachedPanels.filter((p) => p !== panel),
      floatingPanels: state.floatingPanels.filter((f) => f.panelId !== panel),
    });
  },

  redockAllPanels: () => {
    const state = get();
    const all = Array.from(
      new Set([
        ...state.detachedPanels,
        ...state.floatingPanels.map((f) => f.panelId),
      ])
    );
    if (all.length === 0) return;
    let tree = state.dockTree;
    for (const p of all) {
      void closeDetachedWindow(p);
      tree = dockPanelIntoTree(tree, p);
    }
    safeWriteJson(LAYOUT_KEY, { preset: state.layoutPreset, tree });
    set({
      dockTree: tree,
      detachedPanels: [],
      floatingPanels: [],
    });
    get().log('info', `Re-docked ${all.length} detached panel(s) into main window`, 'Lunity.Dock');
  },

  updateFloatingPanel: (panel, patch) => {
    set((s) => ({
      floatingPanels: s.floatingPanels.map((f) =>
        f.panelId === panel ? { ...f, ...patch } : f
      ),
    }));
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
    const scene = importFromSceneFileJson(sceneRaw);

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
      activeScriptPath: null,
      scriptDrafts: {},
      compiledScripts: {},
    });
    await get().compileAllProjectScripts();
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
      scene = importFromSceneFileJson(sceneRaw);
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
      activeScriptPath: null,
      scriptDrafts: {},
      compiledScripts: {},
    });
    await get().compileAllProjectScripts();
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
    const payload = exportToLuminaSceneFile(get().scene);
    await ProjectFS.writeFile(root, scenePath, JSON.stringify(payload, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ sceneDirty: false, projectEntries: entries });
    get().log('info', `Saved LuminaEngine scene to ${scenePath}`, 'Lunity.Scene');
  },

  loadSceneFile: async (relPath) => {
    const root = get().projectRootPath;
    if (!root) return;
    try {
      const raw = await ProjectFS.readFile(root, relPath);
      const scene = importFromSceneFileJson(raw);
      commandHistory.clear();
      set({
        activeScenePath: relPath,
        scene,
        sceneDirty: false,
        selectedNodeIds: scene.nodes[0] ? [scene.nodes[0].id] : [],
        history: commandHistory.getSnapshot(),
      });
      get().log('info', `Loaded scene "${scene.name}" from ${relPath}`, 'Lunity.Scene');
    } catch (err) {
      get().log('error', `Failed to load scene ${relPath}: ${String(err)}`, 'Lunity.Scene');
    }
  },

  importAssetsToProject: async (files, targetFolder) => {
    const root = get().projectRootPath;
    if (!root || files.length === 0) return;
    const cleanDir = targetFolder.replace(/^\/+|\/+$/g, '') || 'Assets';
    for (const file of files) {
      const relPath = `${cleanDir}/${file.name}`;
      await ProjectFS.writeFile(root, relPath, file.content);
      if (!file.name.endsWith('.meta')) {
        const meta = createAssetMeta(relPath);
        await ProjectFS.writeFile(root, `${relPath}.meta`, JSON.stringify(meta, null, 2));
      }
    }
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log(
      'info',
      `Imported ${files.length} asset(s) into ${cleanDir} with .meta GUIDs`,
      'Lunity.Assets'
    );
  },

  instantiateAssetInScene: async (relPath, spawnPosition = [0, 0.75, 0]) => {
    const root = get().projectRootPath;
    if (!root) return;
    const kind = classifyAssetKind(relPath, false);
    if (kind === 'scene') {
      await get().loadSceneFile(relPath);
      return;
    }
    try {
      const raw = await ProjectFS.readFile(root, relPath);
      let assetGuid: string | undefined;
      try {
        const metaRaw = await ProjectFS.readFile(root, `${relPath}.meta`);
        const meta = JSON.parse(metaRaw) as { guid?: string };
        assetGuid = meta.guid;
      } catch {
        // Optional meta
      }

      let spawnedNodes: SceneNodeData[];
      const parsedRaw = JSON.parse(raw) as Partial<LunityPrefabFile>;
      if (parsedRaw.format === 'luprefab' && Array.isArray(parsedRaw.nodes)) {
        const pf = parsedRaw as LunityPrefabFile;
        set((s) => ({ prefabCache: { ...s.prefabCache, [relPath]: pf } }));
        spawnedNodes = instantiatePrefabFile(pf, relPath, spawnPosition);
      } else {
        spawnedNodes = parseLuBenchAssetToNodes(raw, relPath, spawnPosition, assetGuid);
      }
      if (spawnedNodes.length === 0) return;

      const prevSelection = [...get().selectedNodeIds];
      const spawnedClones = spawnedNodes.map(cloneNode);
      const spawnedIds = new Set(spawnedClones.map((n) => n.id));
      const rootSpawnId = spawnedClones[0].id;

      commandHistory.execute({
        label: `Spawn ${spawnedClones[0].name}`,
        execute: () => {
          set((s) => ({
            scene: {
              ...s.scene,
              nodes: [...s.scene.nodes, ...spawnedClones.map(cloneNode)],
            },
            selectedNodeIds: [rootSpawnId],
            sceneDirty: true,
          }));
        },
        undo: () => {
          set((s) => ({
            scene: {
              ...s.scene,
              nodes: s.scene.nodes.filter((n) => !spawnedIds.has(n.id)),
            },
            selectedNodeIds: prevSelection,
            sceneDirty: true,
          }));
        },
      });
      set({ history: commandHistory.getSnapshot() });
      get().log(
        'info',
        `Instantiated LuBench asset "${relPath}" (${spawnedNodes.length} node(s))`,
        'Lunity.LuBench'
      );
    } catch (err) {
      get().log('error', `Failed to instantiate ${relPath}: ${String(err)}`, 'Lunity.LuBench');
    }
  },

  applyShaderAssetToNode: async (relPath, nodeId) => {
    const root = get().projectRootPath;
    if (!root) return;
    const target = get().scene.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    try {
      const raw = await ProjectFS.readFile(root, relPath);
      const shader = parseLuShaderJson(raw, relPath);
      get().updateNodePatch(nodeId, { shader }, `Apply Shader ${shader.name}`);
      get().log('info', `Applied shader "${shader.name}" to "${target.name}"`, 'Lunity.Shader');
    } catch (err) {
      get().log('error', `Failed to apply shader ${relPath}: ${String(err)}`, 'Lunity.Shader');
    }
  },

  deleteProjectAsset: async (relPath) => {
    const root = get().projectRootPath;
    if (!root) return;
    await ProjectFS.deleteEntry(root, relPath);
    if (!relPath.endsWith('.meta')) {
      await ProjectFS.deleteEntry(root, `${relPath}.meta`).catch(() => {});
    }
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Deleted asset ${relPath}`, 'Lunity.Assets');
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

  selectNodeRange: (orderedIds, targetId) => {
    const current = get().selectedNodeIds;
    const anchor = current[current.length - 1];
    if (!anchor) {
      set({ selectedNodeIds: [targetId] });
      return;
    }
    const a = orderedIds.indexOf(anchor);
    const b = orderedIds.indexOf(targetId);
    if (a < 0 || b < 0) {
      set({ selectedNodeIds: [targetId] });
      return;
    }
    const [start, end] = a <= b ? [a, b] : [b, a];
    set({ selectedNodeIds: orderedIds.slice(start, end + 1) });
  },

  createSceneNode: (kind, parentId = null) => {
    const count = get().scene.nodes.length + 1;
    const id = `node-${kind}-${Date.now().toString(36)}-${count}`;
    const nameMap: Record<string, string> = {
      empty: `GameObject (${count})`,
      box: `Cube (${count})`,
      sphere: `Sphere (${count})`,
      capsule: `Capsule (${count})`,
      cylinder: `Cylinder (${count})`,
      cone: `Cone (${count})`,
      plane: `Plane (${count})`,
      torus: `Torus (${count})`,
      light: `Directional Light (${count})`,
      'point-light': `Point Light (${count})`,
      'spot-light': `Spot Light (${count})`,
      camera: `Camera (${count})`,
      audio: `Audio Source (${count})`,
    };
    const baseName = nameMap[kind] ?? `GameObject (${count})`;
    const isPrimitive = ['box', 'sphere', 'capsule', 'cylinder', 'cone', 'plane', 'torus'].includes(
      kind
    );
    const isLight = kind === 'light' || kind === 'point-light' || kind === 'spot-light';

    const newNode: SceneNodeData = {
      id,
      name: baseName,
      parentId,
      active: true,
      visible: true,
      locked: false,
      tag: kind === 'camera' ? 'MainCamera' : 'Untagged',
      layer: 0,
      staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
      transform: {
        position: isLight ? [3, 6, 3] : kind === 'plane' ? [0, 0, 0] : [0, 1, 0],
        rotation: kind === 'light' ? [-45, 30, 0] : kind === 'plane' ? [-90, 0, 0] : [0, 0, 0],
        scale: kind === 'plane' ? [8, 8, 1] : [1, 1, 1],
      },
      primitive: isPrimitive ? (kind as SceneNodeData['primitive']) : null,
      material: isPrimitive
        ? {
            color:
              kind === 'box'
                ? '#4f8cff'
                : kind === 'sphere'
                  ? '#3ddc97'
                  : kind === 'torus'
                    ? '#f5b942'
                    : '#94a3b8',
            roughness: 0.45,
            metalness: 0.18,
            emissive: '#000000',
            emissiveIntensity: 0,
            wireframe: false,
          }
        : undefined,
      light: isLight
        ? {
            kind:
              kind === 'point-light' ? 'point' : kind === 'spot-light' ? 'spot' : 'directional',
            color: '#fff4e0',
            intensity: kind === 'light' ? 1.8 : 4.0,
            castShadow: true,
            range: 30,
          }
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
                props: createDefaultComponentProps('CameraComponent'),
              },
            ]
          : kind === 'audio'
            ? [
                {
                  id: `cmp-${id}`,
                  type: 'AudioSourceComponent',
                  enabled: true,
                  props: createDefaultComponentProps('AudioSourceComponent'),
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

  duplicateSelectedNodes: () => {
    const sel = get().selectedNodeIds;
    if (sel.length === 0) return;
    const prevNodes = get().scene.nodes.map(cloneNode);
    const { nextNodes, newRootIds } = duplicateNodesWithSubtrees(prevNodes, sel);
    if (newRootIds.length === 0) return;
    const nextSnap = nextNodes.map(cloneNode);
    const prevSel = [...sel];

    commandHistory.execute({
      label: `Duplicate ${newRootIds.length} object(s)`,
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: nextSnap.map(cloneNode) },
          selectedNodeIds: [...newRootIds],
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: prevNodes.map(cloneNode) },
          selectedNodeIds: prevSel,
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  deleteSelectedNodes: () => {
    const sel = get().selectedNodeIds;
    if (sel.length === 0) return;
    const currentNodes = get().scene.nodes;
    const removeIds = new Set<string>();
    for (const id of sel) {
      for (const subId of collectSubtreeIds(currentNodes, id)) {
        removeIds.add(subId);
      }
    }
    const prevNodes = currentNodes.map(cloneNode);
    const prevSelection = [...sel];
    commandHistory.execute({
      label: `Delete ${removeIds.size} object(s)`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.filter((n) => !removeIds.has(n.id)),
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

  reparentNode: (nodeId, newParentId) => {
    const nodes = get().scene.nodes;
    const node = nodes.find((n) => n.id === nodeId);
    if (!node || node.parentId === newParentId) return;
    if (newParentId && isDescendant(nodes, nodeId, newParentId)) {
      get().log('warn', 'Cannot parent a GameObject under its own descendant.', 'Lunity.Hierarchy');
      return;
    }
    const oldParentId = node.parentId;
    commandHistory.execute({
      label: `Reparent "${node.name}"`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId ? { ...n, parentId: newParentId } : n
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
              n.id === nodeId ? { ...n, parentId: oldParentId } : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  updateNodePatch: (nodeId, patch, label) => {
    const target = get().scene.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const before = cloneNode(target);
    const after: SceneNodeData = {
      ...before,
      ...patch,
      staticFlags: patch.staticFlags
        ? { ...before.staticFlags, ...patch.staticFlags }
        : before.staticFlags,
      material: patch.material
        ? { ...(before.material ?? { color: '#ffffff', roughness: 0.5, metalness: 0, emissive: '#000000', emissiveIntensity: 0, wireframe: false }), ...patch.material }
        : before.material,
      light: patch.light && before.light ? { ...before.light, ...patch.light } : patch.light ?? before.light,
      camera: patch.camera && before.camera ? { ...before.camera, ...patch.camera } : patch.camera ?? before.camera,
    };

    commandHistory.execute({
      label: label ?? `Edit ${target.name}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) => (n.id === nodeId ? cloneNode(after) : n)),
          },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) => (n.id === nodeId ? cloneNode(before) : n)),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  updateSelectedNodesPatch: (patch, label) => {
    const ids = new Set(get().selectedNodeIds);
    if (ids.size === 0) return;
    const prevNodes = get().scene.nodes.map(cloneNode);
    const nextNodes = prevNodes.map((n) =>
      ids.has(n.id)
        ? {
            ...n,
            ...patch,
            staticFlags: patch.staticFlags ? { ...n.staticFlags, ...patch.staticFlags } : n.staticFlags,
          }
        : n
    );
    commandHistory.execute({
      label: label ?? `Multi-edit ${ids.size} objects`,
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: nextNodes.map(cloneNode) },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: prevNodes.map(cloneNode) },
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

  setLiveLinkModalOpen: (open) => set({ liveLinkModalOpen: open }),

  connectLiveLink: () => {
    const url = get().settings.liveLinkUrl || 'ws://127.0.0.1:47822';
    liveLinkClient.connect(url, true);
    get().log('info', `Connecting to LuBench Live Link at ${url}...`, 'Lunity.LiveLink');
  },

  disconnectLiveLink: () => {
    liveLinkClient.disconnect();
    get().log('info', 'Disconnected from LuBench Live Link', 'Lunity.LiveLink');
  },

  receiveLiveLinkPayload: (payload) => {
    const prevSnapshot: LunitySceneDocument = JSON.parse(JSON.stringify(get().scene));
    const applied = applyLiveLinkPayloadToScene(get().scene, payload);
    if (applied.changedCount === 0) {
      get().log('warn', applied.summary, 'Lunity.LiveLink');
      return;
    }

    const entry: LiveLinkHistoryEntry = {
      id: `ll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      type: String(payload.type),
      target: applied.target,
      summary: applied.summary,
      rawPayload: payload,
      previousSceneSnapshot: prevSnapshot,
    };

    set((s) => ({
      scene: applied.scene,
      sceneDirty: true,
      liveLinkHistory: [entry, ...s.liveLinkHistory].slice(0, 40),
    }));
    get().log('info', `[Live Link] ${applied.summary}`, 'Lunity.LiveLink');
  },

  revertLiveLinkEntry: (entryId) => {
    const entry = get().liveLinkHistory.find((e) => e.id === entryId);
    if (!entry) return;
    set((s) => ({
      scene: JSON.parse(JSON.stringify(entry.previousSceneSnapshot)) as LunitySceneDocument,
      sceneDirty: true,
      liveLinkHistory: s.liveLinkHistory.filter((e) => e.id !== entryId),
    }));
    get().log('info', `Reverted Live Link update (${entry.target})`, 'Lunity.LiveLink');
  },

  bakeLiveLinkToDisk: async (entryId) => {
    const root = get().projectRootPath;
    const entry = get().liveLinkHistory.find((e) => e.id === entryId);
    if (!root || !entry) return;

    const payload = entry.rawPayload;
    const body = payload.data ?? payload.payload ?? payload;
    const relPath =
      payload.sourcePath ??
      (payload.type === 'shader:update'
        ? `Assets/Shaders/${entry.target.replace(/\s+/g, '_')}.lushader.json`
        : `Assets/Models/${entry.target.replace(/\s+/g, '_')}.luasset.json`);

    await ProjectFS.writeFile(root, relPath, JSON.stringify(body, null, 2));
    const meta = createAssetMeta(relPath);
    await ProjectFS.writeFile(root, `${relPath}.meta`, JSON.stringify(meta, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Baked Live Link asset to disk: ${relPath}`, 'Lunity.LiveLink');
  },

  startPlayMode: () => {
    if (get().playState !== 'edit') return;
    if (get().consolePrefs.clearOnPlay) {
      set({ logs: [] });
    }
    const snapshot = JSON.parse(JSON.stringify(get().scene)) as LunitySceneDocument;
    const tree = openOrFocusTab(get().dockTree, 'game');
    set({
      playState: 'playing',
      playModeSnapshot: snapshot,
      keepPlayModeChanges: false,
      dockTree: tree,
      focusedPanel: 'game',
      maximizedPanel: get().gameView.maximizeOnPlay ? 'game' : get().maximizedPanel,
    });
    get().log('info', 'Entered Play Mode (scene snapshot saved for automatic rollback)', 'Lunity.Runtime');
  },

  stopPlayMode: () => {
    if (get().playState === 'edit') return;
    const snapshot = get().playModeSnapshot;
    const keep = get().keepPlayModeChanges;
    set((s) => ({
      playState: 'edit',
      playModeSnapshot: null,
      keepPlayModeChanges: false,
      scene: !keep && snapshot ? snapshot : s.scene,
      maximizedPanel: s.maximizedPanel === 'game' ? null : s.maximizedPanel,
    }));
    get().log(
      'info',
      keep
        ? 'Stopped Play Mode (kept Play Mode edits)'
        : 'Stopped Play Mode (scene restored from pre-play snapshot)',
      'Lunity.Runtime'
    );
  },

  togglePausePlayMode: () => {
    const cur = get().playState;
    if (cur === 'playing') {
      set({ playState: 'paused' });
      get().log('info', 'Play Mode paused', 'Lunity.Runtime');
    } else if (cur === 'paused') {
      set({ playState: 'playing' });
      get().log('info', 'Play Mode resumed', 'Lunity.Runtime');
    }
  },

  stepPlayMode: () => {
    if (get().playState === 'edit') {
      get().startPlayMode();
      set({ playState: 'paused' });
    }
    set((s) => ({ playState: 'paused', playStepToken: s.playStepToken + 1 }));
  },

  setTimeScale: (scale) => set({ timeScale: Math.max(0.05, Math.min(5, scale)) }),
  setKeepPlayModeChanges: (keep) => set({ keepPlayModeChanges: keep }),
  setGameViewPatch: (patch) => set((s) => ({ gameView: { ...s.gameView, ...patch } })),
  setConsolePrefs: (patch) => set((s) => ({ consolePrefs: { ...s.consolePrefs, ...patch } })),

  ensurePrefabLoaded: async (prefabPath) => {
    const cached = get().prefabCache[prefabPath];
    if (cached) return cached;
    const root = get().projectRootPath;
    if (!root) return null;
    try {
      const raw = await ProjectFS.readFile(root, prefabPath);
      const parsed = JSON.parse(raw) as Partial<LunityPrefabFile>;
      if (parsed.format === 'luprefab' && Array.isArray(parsed.nodes)) {
        const pf = parsed as LunityPrefabFile;
        set((s) => ({ prefabCache: { ...s.prefabCache, [prefabPath]: pf } }));
        return pf;
      }
    } catch {
      // ignore
    }
    return null;
  },

  createPrefabFromNode: async (nodeId, targetFolder = 'Prefabs', asVariant = false) => {
    const root = get().projectRootPath;
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    if (!root || !node) {
      get().log('warn', 'Open a project and select a GameObject to create a Prefab.', 'Lunity.Prefabs');
      return;
    }

    const basePrefabPath = asVariant ? node.prefabInstance?.prefabPath : undefined;
    const safeName = (asVariant ? `${node.name}_Variant` : node.name)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Prefab';
    const cleanDir = targetFolder.replace(/^\/+|\/+$/g, '') || 'Prefabs';
    const relPath = `${cleanDir}/${safeName}.luprefab.json`;

    const prefabDoc = createPrefabFromSubtree(
      get().scene.nodes,
      nodeId,
      asVariant ? `${node.name} Variant` : node.name,
      basePrefabPath
    );

    await ProjectFS.writeFile(root, relPath, JSON.stringify(prefabDoc, null, 2));
    await ProjectFS.writeFile(
      root,
      `${relPath}.meta`,
      JSON.stringify(createAssetMeta(relPath), null, 2)
    );
    const entries = await ProjectFS.readTree(root);

    // Bind the scene subtree nodes to the newly created prefab
    const prefabNodeIds = new Set(prefabDoc.nodes.map((n) => n.id));
    set((s) => ({
      projectEntries: entries,
      prefabCache: { ...s.prefabCache, [relPath]: prefabDoc },
      scene: {
        ...s.scene,
        nodes: s.scene.nodes.map((n) =>
          prefabNodeIds.has(n.id)
            ? {
                ...n,
                prefabInstance: {
                  prefabPath: relPath,
                  sourceNodeId: n.id,
                  basePrefabPath,
                },
              }
            : n
        ),
      },
      sceneDirty: true,
    }));
    get().log(
      'info',
      asVariant
        ? `Created Prefab Variant "${relPath}" (base: ${basePrefabPath ?? 'none'})`
        : `Created Prefab "${relPath}" (${prefabDoc.nodes.length} node(s))`,
      'Lunity.Prefabs'
    );
  },

  openPrefabIsolation: async (prefabPath) => {
    const pf = await get().ensurePrefabLoaded(prefabPath);
    if (!pf) {
      get().log('warn', `Cannot open prefab isolation for "${prefabPath}"`, 'Lunity.Prefabs');
      return;
    }
    const existingIso = get().prefabIsolation;
    const returnScene = existingIso
      ? existingIso.returnScene
      : (JSON.parse(JSON.stringify(get().scene)) as LunitySceneDocument);

    const isoScene: LunitySceneDocument = {
      format: 'luscene',
      version: 1,
      name: `[Prefab] ${pf.name}`,
      environment: returnScene.environment,
      nodes: JSON.parse(JSON.stringify(pf.nodes)) as SceneNodeData[],
    };

    set({
      prefabIsolation: {
        prefabPath,
        prefabName: pf.name,
        basePrefabPath: pf.basePrefabPath,
        returnScene,
        returnScenePath: existingIso ? existingIso.returnScenePath : get().activeScenePath,
        returnSelection: existingIso ? existingIso.returnSelection : [...get().selectedNodeIds],
      },
      scene: isoScene,
      selectedNodeIds: pf.rootNodeId ? [pf.rootNodeId] : [],
    });
    get().log('info', `Opened Prefab Isolation Mode: ${prefabPath}`, 'Lunity.Prefabs');
  },

  exitPrefabIsolation: async (saveChanges = true) => {
    const iso = get().prefabIsolation;
    if (!iso) return;

    let restoredScene = iso.returnScene;
    const root = get().projectRootPath;

    if (saveChanges && root) {
      const updatedNodes = JSON.parse(JSON.stringify(get().scene.nodes)) as SceneNodeData[];
      const rootNode = updatedNodes.find((n) => n.parentId === null) ?? updatedNodes[0];
      const updatedPrefab: LunityPrefabFile = {
        format: 'luprefab',
        version: 1,
        name: rootNode?.name ?? iso.prefabName,
        rootNodeId: rootNode?.id ?? '',
        basePrefabPath: iso.basePrefabPath,
        nodes: updatedNodes,
      };
      await ProjectFS.writeFile(root, iso.prefabPath, JSON.stringify(updatedPrefab, null, 2));
      restoredScene = {
        ...iso.returnScene,
        nodes: propagatePrefabToSceneNodes(iso.returnScene.nodes, iso.prefabPath, updatedPrefab),
      };
      set((s) => ({
        prefabCache: { ...s.prefabCache, [iso.prefabPath]: updatedPrefab },
        sceneDirty: true,
      }));
      get().log(
        'info',
        `Saved Prefab "${iso.prefabPath}" and propagated changes to scene instances`,
        'Lunity.Prefabs'
      );
    }

    set({
      prefabIsolation: null,
      scene: restoredScene,
      activeScenePath: iso.returnScenePath,
      selectedNodeIds: iso.returnSelection,
    });
  },

  applyPrefabOverrides: async (nodeId) => {
    const root = get().projectRootPath;
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const prefabPath = node?.prefabInstance?.prefabPath;
    if (!root || !node || !prefabPath) return;

    const pf = await get().ensurePrefabLoaded(prefabPath);
    if (!pf) return;

    const updated = applyInstanceToPrefabFile(pf, node);
    await ProjectFS.writeFile(root, prefabPath, JSON.stringify(updated, null, 2));

    set((s) => ({
      prefabCache: { ...s.prefabCache, [prefabPath]: updated },
      scene: {
        ...s.scene,
        nodes: propagatePrefabToSceneNodes(s.scene.nodes, prefabPath, updated),
      },
      sceneDirty: true,
    }));
    get().log('info', `Applied overrides to "${prefabPath}"`, 'Lunity.Prefabs');
  },

  revertPrefabOverrides: async (nodeId) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const prefabPath = node?.prefabInstance?.prefabPath;
    const sourceNodeId = node?.prefabInstance?.sourceNodeId;
    if (!node || !prefabPath || !sourceNodeId) return;

    const pf = await get().ensurePrefabLoaded(prefabPath);
    const src = pf?.nodes.find((n) => n.id === sourceNodeId);
    if (!src) return;

    const reverted = revertInstanceNodeToSource(node, src);
    get().updateNodePatch(nodeId, reverted, `Revert Prefab (${node.name})`);
    get().log('info', `Reverted "${node.name}" to prefab defaults`, 'Lunity.Prefabs');
  },

  unpackPrefabInstance: (nodeId) => {
    const prevNodes = get().scene.nodes.map(cloneNode);
    const unpacked = unpackPrefabSubtree(prevNodes, nodeId);
    commandHistory.execute({
      label: 'Unpack Prefab',
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: unpacked.map(cloneNode) },
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: prevNodes.map(cloneNode) },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', 'Unpacked Prefab instance into regular GameObjects', 'Lunity.Prefabs');
  },

  openScriptFile: async (relPath) => {
    const root = get().projectRootPath;
    if (!root) return;
    try {
      const existingDraft = get().scriptDrafts[relPath];
      const source = existingDraft ?? (await ProjectFS.readFile(root, relPath));
      const compiled = compileUserScript(source, relPath);
      const tree = openOrFocusTab(get().dockTree, 'scripts');
      set((s) => ({
        activeScriptPath: relPath,
        scriptDrafts: { ...s.scriptDrafts, [relPath]: source },
        compiledScripts: { ...s.compiledScripts, [compiled.className]: compiled },
        dockTree: tree,
        focusedPanel: 'scripts',
      }));
    } catch (err) {
      get().log('error', `Failed to open script ${relPath}: ${String(err)}`, 'Lunity.Scripts');
    }
  },

  setScriptDraft: (relPath, source) => {
    set((s) => ({
      scriptDrafts: { ...s.scriptDrafts, [relPath]: source },
    }));
  },

  saveAndCompileScript: async (relPath) => {
    const root = get().projectRootPath;
    const source = get().scriptDrafts[relPath];
    if (!root || source === undefined) return;
    await ProjectFS.writeFile(root, relPath, source);
    const compiled = compileUserScript(source, relPath);

    set((s) => ({
      compiledScripts: { ...s.compiledScripts, [compiled.className]: compiled },
    }));

    if (compiled.error) {
      get().log('error', `[Script] ${relPath}: ${compiled.error}`, 'Lunity.Scripts');
    } else {
      // Hot-reload: preserve existing serialized fields and add any newly declared fields with defaults
      set((s) => ({
        scene: {
          ...s.scene,
          nodes: s.scene.nodes.map((node) => ({
            ...node,
            components: node.components.map((cmp) => {
              if (cmp.type !== compiled.className) return cmp;
              const nextProps = { ...cmp.props };
              for (const f of compiled.schema.fields) {
                if (!(f.key in nextProps)) nextProps[f.key] = f.defaultValue;
              }
              return { ...cmp, props: nextProps };
            }),
          })),
        },
      }));
      get().log(
        'info',
        `Hot-reloaded script "${compiled.className}" (${compiled.schema.fields.length} serialized props)`,
        'Lunity.Scripts'
      );
    }
  },

  createNewScript: async (className, source) => {
    const root = get().projectRootPath;
    if (!root) return;
    const clean = className.replace(/[^a-zA-Z0-9_]/g, '') || 'NewBehavior';
    const relPath = `Scripts/${clean}.ts`;
    await ProjectFS.writeFile(root, relPath, source);
    await ProjectFS.writeFile(
      root,
      `${relPath}.meta`,
      JSON.stringify(createAssetMeta(relPath), null, 2)
    );
    const entries = await ProjectFS.readTree(root);
    const compiled = compileUserScript(source, relPath);
    const tree = openOrFocusTab(get().dockTree, 'scripts');
    set((s) => ({
      projectEntries: entries,
      activeScriptPath: relPath,
      scriptDrafts: { ...s.scriptDrafts, [relPath]: source },
      compiledScripts: { ...s.compiledScripts, [compiled.className]: compiled },
      dockTree: tree,
      focusedPanel: 'scripts',
    }));
    get().log('info', `Created & compiled script "${relPath}"`, 'Lunity.Scripts');
  },

  compileAllProjectScripts: async () => {
    const root = get().projectRootPath;
    if (!root) return;
    const scripts = get().projectEntries.filter(
      (e) => !e.isDir && (e.extension === 'ts' || e.extension === 'js' || e.extension === 'mjs')
    );
    const drafts: Record<string, string> = {};
    const compiledMap: Record<string, CompiledScriptRecord> = {};
    for (const s of scripts) {
      try {
        const src = await ProjectFS.readFile(root, s.relPath);
        drafts[s.relPath] = src;
        const rec = compileUserScript(src, s.relPath);
        compiledMap[rec.className] = rec;
      } catch {
        // Ignore unreadable script
      }
    }
    set((state) => ({
      scriptDrafts: { ...state.scriptDrafts, ...drafts },
      compiledScripts: { ...state.compiledScripts, ...compiledMap },
    }));
  },

  setPhysicsModalOpen: (open) => set({ physicsModalOpen: open }),

  updatePhysicsSettings: (patch) =>
    set((s) => ({ physicsSettings: { ...s.physicsSettings, ...patch } })),

  togglePhysicsLayerCollision: (layerA, layerB) =>
    set((s) => ({
      physicsSettings: {
        ...s.physicsSettings,
        collisionMatrix: toggleCollisionPair(s.physicsSettings.collisionMatrix, layerA, layerB),
      },
    })),

  setLightingModalOpen: (open) => set({ lightingModalOpen: open }),

  applyLightingPreset: (presetId) => {
    const next = applyEnvironmentPresetToState(get().lightingState, presetId);
    set((s) => ({
      lightingState: next,
      scene: {
        ...s.scene,
        environment: {
          ...s.scene.environment,
          ambientColor: next.ambientColor,
          ambientIntensity: next.ambientIntensity,
          fogEnabled: next.fogEnabled,
          fogColor: next.fogColor,
          fogNear: next.fogNear,
          fogFar: next.fogFar,
        },
      },
      sceneDirty: true,
    }));
    get().log('info', `Applied LuminaEngine environment preset "${presetId}"`, 'Lunity.Lighting');
  },

  updateLightingState: (patch) =>
    set((s) => {
      const next = { ...s.lightingState, ...patch };
      return {
        lightingState: next,
        scene: {
          ...s.scene,
          environment: {
            ...s.scene.environment,
            ambientColor: next.ambientColor,
            ambientIntensity: next.ambientIntensity,
            fogEnabled: next.fogEnabled,
            fogColor: next.fogColor,
            fogNear: next.fogNear,
            fogFar: next.fogFar,
          },
        },
        sceneDirty: true,
      };
    }),

  updatePostProcessing: (patch) =>
    set((s) => ({
      lightingState: {
        ...s.lightingState,
        postProcessing: { ...s.lightingState.postProcessing, ...patch },
      },
    })),

  setInputModalOpen: (open) => set({ inputModalOpen: open }),
  updateInputMap: (doc) => set({ inputMap: doc }),
  saveInputMapToProject: async () => {
    const root = get().projectRootPath;
    if (!root) return;
    const relPath = 'ProjectSettings/InputActions.luinput.json';
    await ProjectFS.writeFile(root, relPath, serializeInputMap(get().inputMap));
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Saved Input Map to ${relPath}`, 'Lunity.Input');
  },

  setAnimationModalOpen: (open) => set({ animationModalOpen: open }),
  updateAnimationClip: (clip) => set({ animationClip: clip }),
  updateAnimatorMachine: (machine) => set({ animatorMachine: machine }),
  saveAnimationToProject: async () => {
    const root = get().projectRootPath;
    if (!root) return;
    const clip = get().animationClip;
    const relPath = `Assets/${clip.name.replace(/\s+/g, '_')}.luanim.json`;
    await ProjectFS.writeFile(root, relPath, JSON.stringify(clip, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Saved Animation Clip to ${relPath}`, 'Lunity.Animation');
  },

  setAudioModalOpen: (open) => set({ audioModalOpen: open }),
  updateAudioMixer: (mixer) => set({ audioMixer: mixer }),
  saveProceduralSoundToProject: async (spec) => {
    const root = get().projectRootPath;
    if (!root) return;
    const relPath = `Assets/${spec.name.replace(/\s+/g, '_')}.lusound.json`;
    await ProjectFS.writeFile(root, relPath, JSON.stringify(spec, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Saved procedural sound preset to ${relPath}`, 'Lunity.Audio');
  },

  setVfxModalOpen: (open) => set({ vfxModalOpen: open }),
  spawnVfxNode: (config) => {
    const vfxNode = buildVfxSceneNode(config);
    const prevSel = [...get().selectedNodeIds];
    commandHistory.execute({
      label: `Spawn VFX (${vfxNode.name})`,
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: [...s.scene.nodes, cloneNode(vfxNode)] },
          selectedNodeIds: [vfxNode.id],
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: s.scene.nodes.filter((n) => n.id !== vfxNode.id) },
          selectedNodeIds: prevSel,
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Spawned GPU-instanced VFX "${vfxNode.name}"`, 'Lunity.VFX');
  },

  setTerrainModalOpen: (open) => set({ terrainModalOpen: open }),
  appendSceneNodes: (nodes, label = 'Add Scene Objects') => {
    if (nodes.length === 0) return;
    const clones = nodes.map(cloneNode);
    const ids = new Set(clones.map((n) => n.id));
    const prevSel = [...get().selectedNodeIds];
    commandHistory.execute({
      label,
      execute: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: [...s.scene.nodes, ...clones.map(cloneNode)] },
          selectedNodeIds: [clones[0].id],
          sceneDirty: true,
        }));
      },
      undo: () => {
        set((s) => ({
          scene: { ...s.scene, nodes: s.scene.nodes.filter((n) => !ids.has(n.id)) },
          selectedNodeIds: prevSel,
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `${label} (${clones.length} object(s))`, 'Lunity.LevelDesign');
  },

  setUiDesignerModalOpen: (open) => set({ uiDesignerModalOpen: open }),
  updateGameUiCanvas: (doc) => set({ gameUiCanvas: doc }),
  saveGameUiToProject: async () => {
    const root = get().projectRootPath;
    if (!root) return;
    const doc = get().gameUiCanvas;
    const relPath = `Assets/${doc.name.replace(/\s+/g, '_')}.luui.json`;
    await ProjectFS.writeFile(root, relPath, JSON.stringify(doc, null, 2));
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log('info', `Saved Game UI Canvas to ${relPath}`, 'Lunity.UI');
  },

  setAiModalOpen: (open) => set({ aiModalOpen: open }),

  setProfilerModalOpen: (open) => set({ profilerModalOpen: open }),

  createNewSceneFile: async (sceneName) => {
    const root = get().projectRootPath;
    if (!root) return;
    const clean = sceneName.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'NewScene';
    const relPath = `Scenes/${clean}.luscene`;
    const newSceneDoc = buildTemplateScene('empty-3d', clean);
    await ProjectFS.writeFile(
      root,
      relPath,
      JSON.stringify(exportToLuminaSceneFile(newSceneDoc), null, 2)
    );
    const entries = await ProjectFS.readTree(root);
    set({
      projectEntries: entries,
      activeScenePath: relPath,
      scene: newSceneDoc,
      sceneDirty: false,
      selectedNodeIds: newSceneDoc.nodes[0] ? [newSceneDoc.nodes[0].id] : [],
    });
    get().log('info', `Created & opened scene "${relPath}"`, 'Lunity.SceneManager');
  },

  markEnvironmentStaticBatched: () => {
    set((s) => ({
      scene: {
        ...s.scene,
        nodes: s.scene.nodes.map((n) => {
          const isDynamic = n.components.some((c) => c.type === 'RigidBody');
          if (isDynamic || n.camera || n.light) return n;
          return {
            ...n,
            staticFlags: { ...n.staticFlags, batching: true, lod: true },
          };
        }),
      },
      sceneDirty: true,
    }));
    get().log('info', 'Marked all static environment meshes for InstanceBatcher', 'Lunity.Optimizer');
  },

  setBuildModalOpen: (open) => set({ buildModalOpen: open }),
  exportBuildToProject: async (bundle) => {
    const root = get().projectRootPath;
    if (!root) return;
    for (const file of bundle.files) {
      await ProjectFS.writeFile(root, `${bundle.outputDir}/${file.name}`, file.content);
    }
    const entries = await ProjectFS.readTree(root);
    set({ projectEntries: entries });
    get().log(
      'info',
      `Exported game build to ${bundle.outputDir} (${bundle.files.length} files, ${(bundle.totalBytes / 1024).toFixed(1)} KB)`,
      'Lunity.Build'
    );
  },

  setEcosystemModalOpen: (open) => set({ ecosystemModalOpen: open }),

  setHelpModalOpen: (open) => set({ helpModalOpen: open }),
  loadDemoScene: (demoScene) => {
    commandHistory.clear();
    set({
      hubOpen: false,
      scene: demoScene,
      sceneDirty: true,
      selectedNodeIds: demoScene.nodes[0] ? [demoScene.nodes[0].id] : [],
      history: commandHistory.getSnapshot(),
    });
    get().log('info', `Loaded interactive demo scene "${demoScene.name}" (${demoScene.nodes.length} objects)`, 'Lunity.Demo');
  },

  addComponentToSelected: (componentType) => {
    const selectedId = get().selectedNodeIds[0];
    if (!selectedId) {
      get().log('warn', 'Select a GameObject before adding a component.', 'Lunity.Inspector');
      return;
    }
    const target = get().scene.nodes.find((n) => n.id === selectedId);
    if (!target) return;
    const customScript = get().compiledScripts[componentType];
    const defaultProps = customScript
      ? Object.fromEntries(customScript.schema.fields.map((f) => [f.key, f.defaultValue]))
      : createDefaultComponentProps(componentType);
    const newComp = {
      id: `cmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      type: componentType,
      enabled: true,
      props: defaultProps,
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

  toggleComponentEnabled: (nodeId, componentId) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const cmp = node?.components.find((c) => c.id === componentId);
    if (!node || !cmp) return;
    const nextVal = !cmp.enabled;
    commandHistory.execute({
      label: `${nextVal ? 'Enable' : 'Disable'} ${cmp.type}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    components: n.components.map((c) =>
                      c.id === componentId ? { ...c, enabled: nextVal } : c
                    ),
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
                    components: n.components.map((c) =>
                      c.id === componentId ? { ...c, enabled: !nextVal } : c
                    ),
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

  updateComponentProp: (nodeId, componentId, key, value) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const cmp = node?.components.find((c) => c.id === componentId);
    if (!node || !cmp) return;
    const prevVal = cmp.props[key];
    commandHistory.execute({
      label: `Edit ${cmp.type}.${key}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    components: n.components.map((c) =>
                      c.id === componentId ? { ...c, props: { ...c.props, [key]: value } } : c
                    ),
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
                    components: n.components.map((c) =>
                      c.id === componentId ? { ...c, props: { ...c.props, [key]: prevVal } } : c
                    ),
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

  removeComponent: (nodeId, componentId) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const cmp = node?.components.find((c) => c.id === componentId);
    if (!node || !cmp) return;
    const prevComps = JSON.parse(JSON.stringify(node.components));
    commandHistory.execute({
      label: `Remove ${cmp.type}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === nodeId
                ? { ...n, components: n.components.filter((c) => c.id !== componentId) }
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
              n.id === nodeId ? { ...n, components: prevComps } : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
  },

  moveComponentOrder: (nodeId, componentId, dir) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const idx = node.components.findIndex((c) => c.id === componentId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= node.components.length) return;
    const reordered = [...node.components];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    set((s) => ({
      scene: {
        ...s.scene,
        nodes: s.scene.nodes.map((n) =>
          n.id === nodeId ? { ...n, components: reordered } : n
        ),
      },
      sceneDirty: true,
    }));
  },

  copyComponent: (nodeId, componentId) => {
    const node = get().scene.nodes.find((n) => n.id === nodeId);
    const cmp = node?.components.find((c) => c.id === componentId);
    if (!cmp) return;
    set({
      componentClipboard: {
        type: cmp.type,
        props: JSON.parse(JSON.stringify(cmp.props)),
      },
    });
    get().log('info', `Copied ${cmp.type} values`, 'Lunity.Inspector');
  },

  pasteComponentToSelected: () => {
    const clip = get().componentClipboard;
    const selectedId = get().selectedNodeIds[0];
    if (!clip || !selectedId) return;
    const target = get().scene.nodes.find((n) => n.id === selectedId);
    if (!target) return;
    const existing = target.components.find((c) => c.type === clip.type);
    const prevComps = JSON.parse(JSON.stringify(target.components));
    const nextComps = existing
      ? target.components.map((c) =>
          c.id === existing.id ? { ...c, props: JSON.parse(JSON.stringify(clip.props)) } : c
        )
      : [
          ...target.components,
          {
            id: `cmp-paste-${Date.now().toString(36)}`,
            type: clip.type,
            enabled: true,
            props: JSON.parse(JSON.stringify(clip.props)),
          },
        ];

    commandHistory.execute({
      label: `Paste ${clip.type} to ${target.name}`,
      execute: () => {
        set((s) => ({
          scene: {
            ...s.scene,
            nodes: s.scene.nodes.map((n) =>
              n.id === selectedId ? { ...n, components: nextComps } : n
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
              n.id === selectedId ? { ...n, components: prevComps } : n
            ),
          },
          sceneDirty: true,
        }));
      },
    });
    set({ history: commandHistory.getSnapshot() });
    get().log('info', `Pasted ${clip.type} onto "${target.name}"`, 'Lunity.Inspector');
  },

  addCustomTag: (tag) => {
    const clean = tag.trim();
    if (!clean || get().customTags.includes(clean)) return;
    set((s) => ({ customTags: [...s.customTags, clean] }));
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
    if (level === 'error' && get().playState === 'playing' && get().consolePrefs.errorPause) {
      set({ playState: 'paused' });
    }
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
