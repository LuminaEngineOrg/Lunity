import { parseLuAssetManifest } from '@lumina-engine/core';
import type {
  AssetKind,
  AssetMetaFile,
  LuAssetMeshData,
  LuShaderData,
  SceneComponentData,
  SceneNodeData,
} from './types';

export function classifyAssetKind(relPath: string, isDir = false): AssetKind {
  if (isDir) return 'folder';
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.luscene')) return 'scene';
  if (lower.endsWith('.luprefab.json') || lower.endsWith('.luprefab')) return 'prefab';
  if (lower.endsWith('.luasset.json') || lower.endsWith('.luasset')) return 'luasset';
  if (lower.endsWith('.lushader.json') || lower.endsWith('.glsl') || lower.endsWith('.frag') || lower.endsWith('.vert')) {
    return 'lushader';
  }
  if (lower.endsWith('.lubench.json') || lower.endsWith('.lubench')) return 'lubench';
  if (lower.endsWith('.glb') || lower.endsWith('.gltf') || lower.endsWith('.obj') || lower.endsWith('.fbx')) {
    return 'model';
  }
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp') || lower.endsWith('.hdr')) {
    return 'texture';
  }
  if (lower.endsWith('.ts') || lower.endsWith('.js') || lower.endsWith('.mjs')) return 'script';
  if (lower.endsWith('.wav') || lower.endsWith('.mp3') || lower.endsWith('.ogg')) return 'audio';
  if (lower.endsWith('.lumat.json') || lower.endsWith('.mat.json')) return 'material';
  return 'other';
}

export function isLuBenchEditable(kind: AssetKind): boolean {
  return kind === 'luasset' || kind === 'prefab' || kind === 'lushader' || kind === 'lubench';
}

export function generateGuid(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createAssetMeta(relPath: string, existingGuid?: string): AssetMetaFile {
  const kind = classifyAssetKind(relPath, false);
  return {
    format: 'lunity-meta',
    version: 1,
    guid: existingGuid || generateGuid(),
    assetKind: kind,
    sourcePath: relPath,
    importedAt: new Date().toISOString(),
    tags: isLuBenchEditable(kind) ? ['lubench', kind] : [kind],
    lubenchRoundTrip: isLuBenchEditable(kind),
  };
}

export function parseLuShaderJson(rawJson: string, sourcePath: string): LuShaderData {
  const data = JSON.parse(rawJson) as Record<string, unknown>;
  const name =
    typeof data.name === 'string'
      ? data.name
      : sourcePath.split('/').pop()?.replace(/\.lushader\.json$/i, '') || 'LuShader';

  const vertexShader =
    typeof data.vertexShader === 'string'
      ? data.vertexShader
      : typeof data.vertex === 'string'
        ? data.vertex
        : `varying vec2 vUv;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

  const fragmentShader =
    typeof data.fragmentShader === 'string'
      ? data.fragmentShader
      : typeof data.fragment === 'string'
        ? data.fragment
        : `uniform float uTime;
uniform vec3 uColorA;
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  float pulse = 0.5 + 0.5 * sin(uTime * 2.5 + vUv.y * 12.0);
  gl_FragColor = vec4(uColorA * (0.65 + 0.35 * pulse), 1.0);
}`;

  const uniforms =
    data.uniforms && typeof data.uniforms === 'object'
      ? (data.uniforms as Record<string, unknown>)
      : { uColorA: '#38bdf8', uColorB: '#3ddc97', uSpeed: 2.0 };

  return {
    name,
    sourcePath,
    vertexShader,
    fragmentShader,
    uniforms,
  };
}

function extractMeshData(obj: Record<string, unknown>): LuAssetMeshData | undefined {
  const candidate = (obj.evaluatedMesh ?? obj.customMesh ?? obj.meshData ?? obj.geometry) as
    | Record<string, unknown>
    | undefined;
  if (!candidate || typeof candidate !== 'object') return undefined;
  const positions = candidate.positions as number[] | undefined;
  if (!Array.isArray(positions) || positions.length < 9) return undefined;
  return {
    positions,
    normals: Array.isArray(candidate.normals) ? (candidate.normals as number[]) : undefined,
    uvs: Array.isArray(candidate.uvs) ? (candidate.uvs as number[]) : undefined,
    indices: Array.isArray(candidate.indices) ? (candidate.indices as number[]) : undefined,
  };
}

function extractComponentsFromLuObject(
  obj: Record<string, unknown>,
  idPrefix: string
): SceneComponentData[] {
  const components: SceneComponentData[] = [];
  const collider = obj.collider as Record<string, unknown> | undefined;
  if (collider && collider.type && collider.type !== 'none') {
    const typeLower = String(collider.type).toLowerCase();
    const cmpType =
      typeLower === 'sphere'
        ? 'SphereCollider'
        : typeLower === 'capsule'
          ? 'CapsuleCollider'
          : typeLower === 'mesh' || typeLower === 'convex'
            ? 'MeshCollider'
            : 'BoxCollider';
    components.push({
      id: `${idPrefix}-col`,
      type: cmpType,
      enabled: true,
      props: {
        size: collider.size ?? [1, 1, 1],
        radius: collider.radius ?? 0.5,
        height: collider.height ?? 1.8,
        isTrigger: Boolean(collider.isTrigger),
      },
    });
  }

  const rb = (obj.rigidBody ?? obj.physics) as Record<string, unknown> | undefined;
  if (rb && (rb.enabled !== false && (rb.mass !== undefined || rb.dynamic || rb.enabled))) {
    components.push({
      id: `${idPrefix}-rb`,
      type: 'RigidBody',
      enabled: true,
      props: {
        mass: Number(rb.mass ?? 1),
        useGravity: rb.useGravity !== false,
        isKinematic: Boolean(rb.isKinematic),
      },
    });
  }

  const joint = obj.joint as Record<string, unknown> | undefined;
  if (joint && joint.type) {
    components.push({
      id: `${idPrefix}-joint`,
      type: 'Joint',
      enabled: true,
      props: {
        jointType: String(joint.type),
        axis: joint.axis ?? [0, 1, 0],
        anchor: joint.anchor ?? [0, 0, 0],
      },
    });
  }

  if (Array.isArray(obj.lods) && obj.lods.length > 0) {
    components.push({
      id: `${idPrefix}-lod`,
      type: 'LODComponent',
      enabled: true,
      props: { lod1Distance: 20, lod2Distance: 55, cullDistance: 140 },
    });
  }

  return components;
}

function asVec3(v: unknown, fallback: [number, number, number]): [number, number, number] {
  if (Array.isArray(v) && v.length >= 3) {
    return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return [
      Number(o.x ?? fallback[0]) || 0,
      Number(o.y ?? fallback[1]) || 0,
      Number(o.z ?? fallback[2]) || 0,
    ];
  }
  return fallback;
}

/**
 * Parse any LuBench native format (.luasset.json, .luprefab.json, .lubench.json)
 * directly into Lunity SceneNodeData[] ready to mount in the 3D viewport and Hierarchy.
 */
export function parseLuBenchAssetToNodes(
  rawJson: string,
  sourcePath: string,
  spawnPosition: [number, number, number] = [0, 0.5, 0],
  assetGuid?: string
): SceneNodeData[] {
  const raw = JSON.parse(rawJson) as Record<string, unknown>;
  const stamp = Date.now().toString(36);
  const fileBaseName =
    sourcePath
      .split('/')
      .pop()
      ?.replace(/\.(luasset|luprefab|lubench)\.json$/i, '')
      ?.replace(/\.(luasset|luprefab|lubench)$/i, '') || 'LuBenchAsset';

  // Case 1: Full .lubench.json workspace or multi-object .luprefab.json with `objects[]`
  const objectsList = (raw.objects ?? (raw.scene as Record<string, unknown> | undefined)?.objects) as
    | Array<Record<string, unknown>>
    | undefined;

  if (Array.isArray(objectsList) && objectsList.length > 0) {
    const rootId = `node-lu-${stamp}-root`;
    const nodes: SceneNodeData[] = [];
    const idMap = new Map<string, string>();
    objectsList.forEach((o, i) => {
      const origId = typeof o.id === 'string' ? o.id : `obj-${i}`;
      idMap.set(origId, `node-lu-${stamp}-${i}`);
    });

    // If multiple objects, wrap in a clean root container GameObject
    if (objectsList.length > 1) {
      nodes.push({
        id: rootId,
        name: typeof raw.name === 'string' ? raw.name : fileBaseName,
        parentId: null,
        active: true,
        visible: true,
        locked: false,
        tag: 'Prop',
        layer: 0,
        staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
        transform: {
          position: [...spawnPosition],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        primitive: null,
        luAsset: {
          sourcePath,
          assetGuid,
          assetId: typeof raw.id === 'string' ? raw.id : fileBaseName,
        },
        components: [],
      });
    }

    objectsList.forEach((o, i) => {
      const origId = typeof o.id === 'string' ? o.id : `obj-${i}`;
      const nodeId = idMap.get(origId)!;
      const origParent = typeof o.parentId === 'string' ? o.parentId : null;
      const mappedParent =
        origParent && idMap.has(origParent)
          ? idMap.get(origParent)!
          : objectsList.length > 1
            ? rootId
            : null;

      const meshData = extractMeshData(o);
      const mat = (o.material ?? {}) as Record<string, unknown>;
      const primType = typeof o.type === 'string' ? o.type.toLowerCase() : 'box';
      const validPrim: SceneNodeData['primitive'] = meshData
        ? null
        : (['box', 'sphere', 'capsule', 'cylinder', 'cone', 'plane', 'torus'].includes(primType)
            ? (primType as SceneNodeData['primitive'])
            : 'box');

      const pos = asVec3(o.position, [0, 0, 0]);
      nodes.push({
        id: nodeId,
        name: typeof o.name === 'string' ? o.name : `${fileBaseName}_${i + 1}`,
        parentId: mappedParent,
        active: o.visible !== false,
        visible: o.visible !== false,
        locked: false,
        tag: typeof o.tag === 'string' ? o.tag : 'Prop',
        layer: 0,
        staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
        transform: {
          position:
            objectsList.length === 1
              ? [spawnPosition[0] + pos[0], spawnPosition[1] + pos[1], spawnPosition[2] + pos[2]]
              : pos,
          rotation: asVec3(o.rotation, [0, 0, 0]),
          scale: asVec3(o.scale, [1, 1, 1]),
        },
        primitive: validPrim,
        luAsset: {
          sourcePath,
          assetGuid,
          assetId: origId,
          meshData,
        },
        material: {
          color: typeof mat.color === 'string' ? mat.color : '#8cb8ff',
          roughness: Number(mat.roughness ?? 0.45),
          metalness: Number(mat.metalness ?? 0.2),
          emissive: typeof mat.emissive === 'string' ? mat.emissive : '#000000',
          emissiveIntensity: Number(mat.emissiveIntensity ?? 0),
          wireframe: Boolean(mat.wireframe),
        },
        components: extractComponentsFromLuObject(o, nodeId),
      });
    });

    return nodes;
  }

  // Case 2: Standard single LuAsset manifest validated via @lumina-engine/core parseLuAssetManifest
  const parsed = parseLuAssetManifest(raw) as unknown as Record<string, unknown>;
  const nodeId = `node-lu-${stamp}-0`;
  const meshData = extractMeshData(raw);
  const mat = (parsed.material ?? raw.material ?? {}) as Record<string, unknown>;
  const shaderSpec = (parsed.shader ?? raw.shader) as Record<string, unknown> | undefined;
  const primRaw = String(raw.primitive ?? raw.shape ?? 'box').toLowerCase();
  const primitive: SceneNodeData['primitive'] = meshData
    ? null
    : (['box', 'sphere', 'capsule', 'cylinder', 'cone', 'plane', 'torus'].includes(primRaw)
        ? (primRaw as SceneNodeData['primitive'])
        : 'box');

  const node: SceneNodeData = {
    id: nodeId,
    name:
      typeof raw.name === 'string' && raw.name
        ? raw.name
        : typeof parsed.name === 'string' && parsed.name
          ? parsed.name
          : fileBaseName,
    parentId: null,
    active: true,
    visible: true,
    locked: false,
    tag: typeof raw.tag === 'string' ? raw.tag : 'Prop',
    layer: 0,
    staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
    transform: {
      position: [...spawnPosition],
      rotation: [0, 0, 0],
      scale: asVec3(raw.scale, [1, 1, 1]),
    },
    primitive,
    luAsset: {
      sourcePath,
      assetGuid,
      assetId: typeof raw.id === 'string' ? raw.id : fileBaseName,
      meshData,
    },
    shader: shaderSpec
      ? parseLuShaderJson(JSON.stringify(shaderSpec), sourcePath)
      : undefined,
    material: {
      color: typeof mat.color === 'string' ? mat.color : '#4f8cff',
      roughness: Number(mat.roughness ?? 0.4),
      metalness: Number(mat.metalness ?? 0.25),
      emissive: typeof mat.emissive === 'string' ? mat.emissive : '#000000',
      emissiveIntensity: Number(mat.emissiveIntensity ?? 0),
      wireframe: Boolean(mat.wireframe),
    },
    components: extractComponentsFromLuObject(raw, nodeId),
  };

  return [node];
}

// Built-in LuBench Sample Assets seeded into every new Lunity project!
export const SAMPLE_LUBENCH_CRATE_ASSET = {
  format: 'luasset',
  version: 1,
  id: 'lubench_sci_fi_crate',
  name: 'LuBench Sci-Fi Crate',
  primitive: 'box',
  scale: [1.4, 1.4, 1.4],
  tag: 'Prop',
  material: {
    color: '#38bdf8',
    roughness: 0.32,
    metalness: 0.65,
    emissive: '#0ea5e9',
    emissiveIntensity: 0.2,
  },
  collider: {
    type: 'box',
    size: [1.4, 1.4, 1.4],
    isTrigger: false,
  },
  rigidBody: {
    enabled: true,
    mass: 18,
    useGravity: true,
  },
};

export const SAMPLE_LUBENCH_HOLO_SHADER = {
  format: 'lushader',
  version: 1,
  name: 'HoloPulse Shader',
  uniforms: {
    uColorA: '#38bdf8',
    uColorB: '#3ddc97',
    uSpeed: 2.4,
  },
  vertexShader: `varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
  fragmentShader: `uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uSpeed;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
  float scan = 0.5 + 0.5 * sin(vWorldPos.y * 14.0 - uTime * uSpeed * 3.0);
  float fresnel = pow(1.0 - abs(vNormal.z), 2.0);
  vec3 col = mix(uColorA, uColorB, scan * 0.65 + fresnel * 0.35);
  gl_FragColor = vec4(col, 1.0);
}`,
};
