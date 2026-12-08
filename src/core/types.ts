export type ThemeMode = 'dark' | 'light';
export type LanguageCode = 'en' | 'ru' | 'de';

export type ProjectTemplateId = 'empty-3d' | 'first-person' | 'physics-sandbox' | 'zombie-fps';

export type DockPanelId =
  | 'scene'
  | 'game'
  | 'hierarchy'
  | 'inspector'
  | 'project'
  | 'console'
  | 'scripts';

export type LayoutPresetId = 'default' | '2x3' | 'wide' | 'tall';

export type DockDropZone = 'center' | 'left' | 'right' | 'top' | 'bottom';

export interface DockTabGroupNode {
  type: 'tabs';
  id: string;
  tabs: DockPanelId[];
  activeTab: DockPanelId;
}

export interface DockSplitNode {
  type: 'split';
  id: string;
  direction: 'row' | 'column';
  sizes: number[]; // Normalized weights summing to 100
  children: DockNode[];
}

export type DockNode = DockTabGroupNode | DockSplitNode;

export interface FsEntry {
  name: string;
  path: string;
  relPath: string;
  isDir: boolean;
  sizeBytes: number;
  modifiedMs: number;
  extension: string;
}

export interface LunityProjectManifest {
  format: 'lunity-project';
  schemaVersion: number;
  id: string;
  name: string;
  template: ProjectTemplateId;
  lunityVersion: string;
  engineVersion: string;
  defaultScene: string;
  createdAt: string;
  updatedAt: string;
  settings: {
    physicsFixedStep: number;
    gravity: [number, number, number];
    renderToneMapping: 'ACESFilmic' | 'AgX' | 'Neutral' | 'Reinhard';
    luBenchLiveLinkPort: number;
  };
}

export interface RecentProjectRecord {
  id: string;
  name: string;
  rootPath: string;
  template: ProjectTemplateId;
  engineVersion: string;
  lastOpenedAt: string;
  storageMode: 'native' | 'virtual';
}

export interface EditorSettings {
  theme: ThemeMode;
  language: LanguageCode;
  lubenchPath: string;
  luminaHubPath: string;
  liveLinkUrl: string;
  autoSaveEnabled: boolean;
  autoSaveIntervalSec: number;
}

export type ConsoleLogLevel = 'info' | 'warn' | 'error';

export interface ConsoleLogEntry {
  id: string;
  level: ConsoleLogLevel;
  message: string;
  source: string;
  timestamp: number;
  count: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export type AssetKind =
  | 'folder'
  | 'scene'
  | 'prefab'
  | 'luasset'
  | 'lushader'
  | 'lubench'
  | 'model'
  | 'texture'
  | 'script'
  | 'audio'
  | 'material'
  | 'other';

export interface AssetMetaFile {
  format: 'lunity-meta';
  version: number;
  guid: string;
  assetKind: AssetKind;
  sourcePath: string;
  importedAt: string;
  tags: string[];
  lubenchRoundTrip: boolean;
}

export interface LuAssetMeshData {
  positions: number[];
  normals?: number[];
  uvs?: number[];
  indices?: number[];
}

export interface LuShaderData {
  name: string;
  sourcePath?: string;
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, unknown>;
}

export interface SceneComponentData {
  id: string;
  type: string;
  enabled: boolean;
  props: Record<string, unknown>;
}

export interface SceneNodeData {
  id: string;
  name: string;
  parentId: string | null;
  active: boolean;
  visible: boolean;
  locked: boolean;
  tag: string;
  layer: number;
  staticFlags: {
    batching: boolean;
    lod: boolean;
    navigation: boolean;
    occlusion: boolean;
  };
  transform: {
    position: [number, number, number];
    rotation: [number, number, number]; // degrees in editor UI
    scale: [number, number, number];
  };
  primitive?: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'cone' | 'plane' | 'torus' | null;
  luAsset?: {
    sourcePath: string;
    assetGuid?: string;
    assetId?: string;
    meshData?: LuAssetMeshData;
  };
  prefabInstance?: {
    prefabPath: string;
    sourceNodeId: string;
    basePrefabPath?: string;
  };
  shader?: LuShaderData;
  material?: {
    color: string;
    roughness: number;
    metalness: number;
    emissive: string;
    emissiveIntensity: number;
    wireframe: boolean;
  };
  light?: {
    kind: 'directional' | 'point' | 'spot' | 'hemisphere';
    color: string;
    intensity: number;
    castShadow: boolean;
    range?: number;
  };
  camera?: {
    fov: number;
    near: number;
    far: number;
    isMain: boolean;
    clearColor: string;
  };
  components: SceneComponentData[];
}

export interface LunitySceneDocument {
  format: 'luscene';
  version: number;
  name: string;
  environment: {
    preset: 'studio' | 'sunset' | 'night' | 'overcast' | 'dawn';
    ambientColor: string;
    ambientIntensity: number;
    fogEnabled: boolean;
    fogColor: string;
    fogNear: number;
    fogFar: number;
  };
  nodes: SceneNodeData[];
}
