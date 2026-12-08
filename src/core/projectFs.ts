import {
  createAssetMeta,
  SAMPLE_LUBENCH_CRATE_ASSET,
  SAMPLE_LUBENCH_HOLO_SHADER,
} from './luBenchBridge';
import {
  buildZombieFpsInitialFiles,
  buildZombieFpsScene,
} from './zombieFpsProject';
import type {
  FsEntry,
  LunityProjectManifest,
  LunitySceneDocument,
  ProjectTemplateId,
} from './types';

export const LUNITY_VERSION = '0.22.0';
const VIRTUAL_STORAGE_PREFIX = 'lunity.vfs.v1.';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export function buildTemplateScene(
  template: ProjectTemplateId,
  sceneName = 'Main'
): LunitySceneDocument {
  if (template === 'zombie-fps') {
    return buildZombieFpsScene(sceneName);
  }
  const baseNodes: LunitySceneDocument['nodes'] = [
    {
      id: 'node-main-camera',
      name: 'Main Camera',
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: 'MainCamera',
      layer: 0,
      staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
      transform: { position: [0, 3.5, 8], rotation: [-18, 0, 0], scale: [1, 1, 1] },
      camera: { fov: 60, near: 0.1, far: 1000, isMain: true, clearColor: '#141923' },
      components: [
        {
          id: 'cmp-cam-1',
          type: 'CameraComponent',
          enabled: true,
          props: { fov: 60, near: 0.1, far: 1000, isMain: true },
        },
      ],
    },
    {
      id: 'node-dir-light',
      name: 'Directional Light',
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: 'Untagged',
      layer: 0,
      staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
      transform: { position: [6, 10, 6], rotation: [-45, 35, 0], scale: [1, 1, 1] },
      light: { kind: 'directional', color: '#fff4e0', intensity: 2.2, castShadow: true },
      components: [],
    },
    {
      id: 'node-ground',
      name: 'Ground Plane',
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: 'Ground',
      layer: 0,
      staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
      transform: { position: [0, -0.25, 0], rotation: [0, 0, 0], scale: [24, 0.5, 24] },
      primitive: 'box',
      material: {
        color: '#2b3242',
        roughness: 0.85,
        metalness: 0.05,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
      components: [
        {
          id: 'cmp-ground-col',
          type: 'BoxCollider',
          enabled: true,
          props: { size: [24, 0.5, 24], isTrigger: false },
        },
      ],
    },
  ];

  if (template === 'first-person') {
    baseNodes.push(
      {
        id: 'node-player',
        name: 'Player Controller',
        parentId: null,
        active: true,
        visible: true,
        locked: false,
        tag: 'Player',
        layer: 1,
        staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
        transform: { position: [0, 1.1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        primitive: 'capsule',
        material: {
          color: '#4f8cff',
          roughness: 0.4,
          metalness: 0.2,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        },
        components: [
          {
            id: 'cmp-player-cap',
            type: 'CapsuleCollider',
            enabled: true,
            props: { radius: 0.4, height: 1.8, stepHeight: 0.35 },
          },
          {
            id: 'cmp-player-rb',
            type: 'RigidBody',
            enabled: true,
            props: { mass: 75, useGravity: true, isKinematic: false },
          },
          {
            id: 'cmp-player-script',
            type: 'FirstPersonMotor',
            enabled: true,
            props: { moveSpeed: 6.5, jumpForce: 5.5, mouseSensitivity: 0.002 },
          },
        ],
      },
      {
        id: 'node-pillar-1',
        name: 'Cover Crate',
        parentId: null,
        active: true,
        visible: true,
        locked: false,
        tag: 'Prop',
        layer: 0,
        staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
        transform: { position: [3.2, 0.75, -3.5], rotation: [0, 22, 0], scale: [1.5, 1.5, 1.5] },
        primitive: 'box',
        material: {
          color: '#d97706',
          roughness: 0.6,
          metalness: 0.15,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        },
        components: [
          {
            id: 'cmp-crate-col',
            type: 'BoxCollider',
            enabled: true,
            props: { size: [1.5, 1.5, 1.5], isTrigger: false },
          },
        ],
      }
    );
  } else if (template === 'physics-sandbox') {
    baseNodes.push(
      {
        id: 'node-chassis',
        name: 'Vehicle Chassis',
        parentId: null,
        active: true,
        visible: true,
        locked: false,
        tag: 'Vehicle',
        layer: 2,
        staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
        transform: { position: [0, 1.2, 0], rotation: [0, 0, 0], scale: [2.0, 0.7, 4.2] },
        primitive: 'box',
        material: {
          color: '#ef4444',
          roughness: 0.28,
          metalness: 0.65,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        },
        components: [
          {
            id: 'cmp-veh-rb',
            type: 'RigidBody',
            enabled: true,
            props: { mass: 1200, useGravity: true, linearDrag: 0.12 },
          },
          {
            id: 'cmp-veh-col',
            type: 'BoxCollider',
            enabled: true,
            props: { size: [2.0, 0.7, 4.2], isTrigger: false },
          },
        ],
      },
      {
        id: 'node-ramp',
        name: 'Test Ramp',
        parentId: null,
        active: true,
        visible: true,
        locked: false,
        tag: 'Environment',
        layer: 0,
        staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
        transform: { position: [0, 0.6, -7.5], rotation: [16, 0, 0], scale: [5, 0.35, 6] },
        primitive: 'box',
        material: {
          color: '#3ddc97',
          roughness: 0.55,
          metalness: 0.2,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        },
        components: [
          {
            id: 'cmp-ramp-col',
            type: 'BoxCollider',
            enabled: true,
            props: { size: [5, 0.35, 6], isTrigger: false },
          },
        ],
      }
    );
  } else {
    baseNodes.push({
      id: 'node-hero-cube',
      name: 'Hero Cube',
      parentId: null,
      active: true,
      visible: true,
      locked: false,
      tag: 'Untagged',
      layer: 0,
      staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
      transform: { position: [0, 0.75, 0], rotation: [0, 28, 0], scale: [1.5, 1.5, 1.5] },
      primitive: 'box',
      material: {
        color: '#4f8cff',
        roughness: 0.35,
        metalness: 0.25,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
      components: [
        {
          id: 'cmp-hero-col',
          type: 'BoxCollider',
          enabled: true,
          props: { size: [1.5, 1.5, 1.5], isTrigger: false },
        },
      ],
    });
  }

  return {
    format: 'luscene',
    version: 1,
    name: sceneName,
    environment: {
      preset: 'studio',
      ambientColor: '#9fb4d8',
      ambientIntensity: 0.55,
      fogEnabled: false,
      fogColor: '#141923',
      fogNear: 20,
      fogFar: 120,
    },
    nodes: baseNodes,
  };
}

export function buildTemplateInitialFiles(
  template: ProjectTemplateId
): Array<[string, string]> {
  if (template === 'zombie-fps') {
    return [
      ...buildZombieFpsInitialFiles(),
      [
        'Assets/Models/LuminaCrate.luasset.json',
        JSON.stringify(SAMPLE_LUBENCH_CRATE_ASSET, null, 2),
      ],
      [
        'Assets/Models/LuminaCrate.luasset.json.meta',
        JSON.stringify(createAssetMeta('Assets/Models/LuminaCrate.luasset.json'), null, 2),
      ],
      [
        'Assets/Shaders/HoloPulse.lushader.json',
        JSON.stringify(SAMPLE_LUBENCH_HOLO_SHADER, null, 2),
      ],
      [
        'Assets/Shaders/HoloPulse.lushader.json.meta',
        JSON.stringify(createAssetMeta('Assets/Shaders/HoloPulse.lushader.json'), null, 2),
      ],
    ];
  }
  const sceneDoc = buildTemplateScene(template, 'Main');
  const starterScript =
    template === 'first-person'
      ? `import { Component } from '@lumina-engine/core';

export class FirstPersonMotor extends Component {
  static properties = {
    moveSpeed: { type: 'number', default: 6.5, min: 1, max: 25 },
    jumpForce: { type: 'number', default: 5.5, min: 1, max: 20 }
  };

  onUpdate(dt: number) {
    // Driven by LuminaEngine InputManager in Play Mode
    void dt;
  }
}
`
      : `import { Component } from '@lumina-engine/core';

export class SpinBehavior extends Component {
  static properties = {
    speed: { type: 'number', default: 1.2, min: -10, max: 10 }
  };

  onUpdate(dt: number) {
    if (this.gameObject?.mesh) {
      this.gameObject.mesh.rotation.y += (this.speed ?? 1.2) * dt;
    }
  }
}
`;

  const scriptPath =
    template === 'first-person' ? 'Scripts/FirstPersonMotor.ts' : 'Scripts/SpinBehavior.ts';

  return [
    ['Scenes/Main.luscene', JSON.stringify(sceneDoc, null, 2)],
    [scriptPath, starterScript],
    [
      'ProjectSettings/Layers.json',
      JSON.stringify(
        {
          layers: ['Default', 'Player', 'Vehicle', 'Environment', 'UI', 'Triggers'],
          tags: ['Untagged', 'MainCamera', 'Player', 'Vehicle', 'Ground', 'Prop', 'Environment'],
        },
        null,
        2
      ),
    ],
    [
      'Assets/README.txt',
      'Drop .luasset.json, .luprefab.json, .lushader.json, .glb, .obj or PBR textures from LuBench here.\n',
    ],
    [
      'Assets/Models/LuminaCrate.luasset.json',
      JSON.stringify(SAMPLE_LUBENCH_CRATE_ASSET, null, 2),
    ],
    [
      'Assets/Models/LuminaCrate.luasset.json.meta',
      JSON.stringify(createAssetMeta('Assets/Models/LuminaCrate.luasset.json'), null, 2),
    ],
    [
      'Assets/Shaders/HoloPulse.lushader.json',
      JSON.stringify(SAMPLE_LUBENCH_HOLO_SHADER, null, 2),
    ],
    [
      'Assets/Shaders/HoloPulse.lushader.json.meta',
      JSON.stringify(createAssetMeta('Assets/Shaders/HoloPulse.lushader.json'), null, 2),
    ],
  ];
}

export function buildManifest(
  name: string,
  template: ProjectTemplateId,
  engineVersion: string
): LunityProjectManifest {
  const now = new Date().toISOString();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'project';
  return {
    format: 'lunity-project',
    schemaVersion: 1,
    id: `${slug}-${Date.now().toString(36)}`,
    name,
    template,
    lunityVersion: LUNITY_VERSION,
    engineVersion,
    defaultScene: 'Scenes/Main.luscene',
    createdAt: now,
    updatedAt: now,
    settings: {
      physicsFixedStep: 1 / 60,
      gravity: [0, -9.81, 0],
      renderToneMapping: 'ACESFilmic',
      luBenchLiveLinkPort: 47822,
    },
  };
}

// --- Virtual FS storage (used in browser dev mode & unit tests) ---

interface VirtualProjectStore {
  manifest: LunityProjectManifest;
  files: Record<string, string>;
  folders: string[];
}

const memoryFallback = new Map<string, string>();

function storageGet(key: string): string | null {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem(key);
  }
  return memoryFallback.get(key) ?? null;
}

function storageSet(key: string, value: string): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(key, value);
  } else {
    memoryFallback.set(key, value);
  }
}

function buildEntriesFromVirtual(rootPath: string, vstore: VirtualProjectStore): FsEntry[] {
  const entries: FsEntry[] = [];
  const now = Date.now();
  const seenDirs = new Set<string>(vstore.folders);

  for (const relPath of Object.keys(vstore.files)) {
    const parts = relPath.split('/');
    for (let i = 1; i < parts.length; i++) {
      seenDirs.add(parts.slice(0, i).join('/'));
    }
  }

  for (const dir of seenDirs) {
    const name = dir.split('/').pop() ?? dir;
    entries.push({
      name,
      path: `${rootPath}/${dir}`,
      relPath: dir,
      isDir: true,
      sizeBytes: 0,
      modifiedMs: now,
      extension: '',
    });
  }

  for (const [relPath, content] of Object.entries(vstore.files)) {
    const name = relPath.split('/').pop() ?? relPath;
    const dot = name.lastIndexOf('.');
    const extension = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
    entries.push({
      name,
      path: `${rootPath}/${relPath}`,
      relPath,
      isDir: false,
      sizeBytes: content.length,
      modifiedMs: now,
      extension,
    });
  }

  entries.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return entries;
}

export interface ProjectOpenResult {
  rootPath: string;
  manifest: LunityProjectManifest;
  entries: FsEntry[];
  storageMode: 'native' | 'virtual';
}

export const ProjectFS = {
  async pickFolder(title?: string): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<string | null>('pick_project_folder', { title });
  },

  async createProject(
    rootPath: string,
    name: string,
    template: ProjectTemplateId,
    engineVersion: string
  ): Promise<ProjectOpenResult> {
    const manifest = buildManifest(name, template, engineVersion);
    const initialFiles = buildTemplateInitialFiles(template);
    const manifestJson = JSON.stringify(manifest, null, 2);

    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      const payload = await tauriInvoke<{
        rootPath: string;
        manifestJson: string;
        entries: FsEntry[];
      }>('create_lunity_project', {
        rootPath,
        manifestJson,
        initialFiles,
      });
      return {
        rootPath: payload.rootPath,
        manifest: JSON.parse(payload.manifestJson) as LunityProjectManifest,
        entries: payload.entries,
        storageMode: 'native',
      };
    }

    const vRoot = rootPath.startsWith('virtual://') ? rootPath : `virtual://${manifest.id}`;
    const files: Record<string, string> = {
      'project.lunity.json': manifestJson,
    };
    for (const [rel, content] of initialFiles) {
      files[rel] = content;
    }
    const vstore: VirtualProjectStore = {
      manifest,
      files,
      folders: [
        'Assets',
        'Assets/Models',
        'Assets/Textures',
        'Assets/Shaders',
        'Scenes',
        'Prefabs',
        'Scripts',
        'Materials',
        'ProjectSettings',
      ],
    };
    storageSet(VIRTUAL_STORAGE_PREFIX + vRoot, JSON.stringify(vstore));
    return {
      rootPath: vRoot,
      manifest,
      entries: buildEntriesFromVirtual(vRoot, vstore),
      storageMode: 'virtual',
    };
  },

  async openProject(rootPath: string): Promise<ProjectOpenResult> {
    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      const payload = await tauriInvoke<{
        rootPath: string;
        manifestJson: string;
        entries: FsEntry[];
      }>('open_lunity_project', { rootPath });
      return {
        rootPath: payload.rootPath,
        manifest: JSON.parse(payload.manifestJson) as LunityProjectManifest,
        entries: payload.entries,
        storageMode: 'native',
      };
    }

    const raw = storageGet(VIRTUAL_STORAGE_PREFIX + rootPath);
    if (!raw) {
      throw new Error(`Virtual project not found: ${rootPath}`);
    }
    const vstore = JSON.parse(raw) as VirtualProjectStore;
    return {
      rootPath,
      manifest: vstore.manifest,
      entries: buildEntriesFromVirtual(rootPath, vstore),
      storageMode: 'virtual',
    };
  },

  async readTree(rootPath: string): Promise<FsEntry[]> {
    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      return tauriInvoke<FsEntry[]>('read_project_tree', { rootPath });
    }
    const raw = storageGet(VIRTUAL_STORAGE_PREFIX + rootPath);
    if (!raw) return [];
    const vstore = JSON.parse(raw) as VirtualProjectStore;
    return buildEntriesFromVirtual(rootPath, vstore);
  },

  async readFile(rootPath: string, relPath: string): Promise<string> {
    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      return tauriInvoke<string>('read_project_file', { rootPath, relPath });
    }
    const raw = storageGet(VIRTUAL_STORAGE_PREFIX + rootPath);
    if (!raw) throw new Error(`Project not found: ${rootPath}`);
    const vstore = JSON.parse(raw) as VirtualProjectStore;
    if (!(relPath in vstore.files)) {
      throw new Error(`File not found: ${relPath}`);
    }
    return vstore.files[relPath];
  },

  async writeFile(rootPath: string, relPath: string, contents: string): Promise<void> {
    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      await tauriInvoke<void>('write_project_file', { rootPath, relPath, contents });
      return;
    }
    const raw = storageGet(VIRTUAL_STORAGE_PREFIX + rootPath);
    if (!raw) throw new Error(`Project not found: ${rootPath}`);
    const vstore = JSON.parse(raw) as VirtualProjectStore;
    vstore.files[relPath] = contents;
    storageSet(VIRTUAL_STORAGE_PREFIX + rootPath, JSON.stringify(vstore));
  },

  async deleteEntry(rootPath: string, relPath: string): Promise<void> {
    if (isTauriRuntime() && !rootPath.startsWith('virtual://')) {
      await tauriInvoke<void>('delete_project_entry', { rootPath, relPath });
      return;
    }
    const raw = storageGet(VIRTUAL_STORAGE_PREFIX + rootPath);
    if (!raw) return;
    const vstore = JSON.parse(raw) as VirtualProjectStore;
    delete vstore.files[relPath];
    for (const key of Object.keys(vstore.files)) {
      if (key.startsWith(`${relPath}/`)) delete vstore.files[key];
    }
    vstore.folders = vstore.folders.filter(
      (f) => f !== relPath && !f.startsWith(`${relPath}/`)
    );
    storageSet(VIRTUAL_STORAGE_PREFIX + rootPath, JSON.stringify(vstore));
  },

  async launchLuBench(executablePath: string, assetPath?: string): Promise<void> {
    if (!isTauriRuntime()) {
      throw new Error('Launching external LuBench executable requires the Tauri desktop app.');
    }
    await tauriInvoke<void>('launch_lubench', { executablePath, assetPath });
  },
};
