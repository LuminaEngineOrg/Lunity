import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import {
  buildGeometryFromMeshData,
  Renderer as LuminaRenderer,
  Scene as LuminaScene,
} from '@lumina-engine/core';
import {
  Compass,
  Crosshair,
  Eye,
  Grid3X3,
  Hand,
  Magnet,
  Maximize,
  Move,
  RotateCw,
  Scaling,
} from 'lucide-react';
import { getThreeToneMapping } from '../../core/graphicsSettings';
import { createNativeCursorBridge } from '../../core/nativeCursor';
import type { SceneNodeData } from '../../core/types';
import { ContextMenu, type ContextMenuState } from '../ContextMenu';
import {
  computeFocusDistance,
  DEG2RAD,
  degToRadTuple,
  findNearestVertex,
  getOrientationVector,
  radToDegTuple,
  roundVec3,
  snapVec3,
  type OrientationPreset,
  type ShadingMode,
  type ViewportTool,
} from '../../core/viewportMath';
import { useEditorStore } from '../../store/useEditorStore';

function createInfiniteGridMesh(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(2, 2, 1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uGridScale1: { value: 1.0 },
      uGridScale2: { value: 10.0 },
      uFadeDistance: { value: 95.0 },
      uColorMinor: { value: new THREE.Color('#3b4559') },
      uColorMajor: { value: new THREE.Color('#5a6a88') },
      uColorX: { value: new THREE.Color('#ef4444') },
      uColorZ: { value: new THREE.Color('#3b82f6') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = vec3(position.x * 160.0, 0.0, position.y * 160.0);
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uGridScale1;
      uniform float uGridScale2;
      uniform float uFadeDistance;
      uniform vec3 uColorMinor;
      uniform vec3 uColorMajor;
      uniform vec3 uColorX;
      uniform vec3 uColorZ;
      varying vec3 vWorldPos;

      float gridFactor(vec2 coord, float scale, float lineWidth) {
        vec2 p = coord / scale;
        vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
        float line = min(g.x, g.y);
        return 1.0 - min(line / lineWidth, 1.0);
      }

      void main() {
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fade = clamp(1.0 - dist / uFadeDistance, 0.0, 1.0);
        fade = fade * fade;
        if (fade < 0.01) discard;

        float minor = gridFactor(vWorldPos.xz, uGridScale1, 1.0) * 0.42;
        float major = gridFactor(vWorldPos.xz, uGridScale2, 1.35) * 0.78;

        vec3 color = mix(uColorMinor, uColorMajor, step(minor, major));
        float alpha = max(minor, major);

        vec2 fw = max(fwidth(vWorldPos.xz), vec2(0.001));
        float axisX = 1.0 - smoothstep(0.0, fw.y * 1.8, abs(vWorldPos.z));
        float axisZ = 1.0 - smoothstep(0.0, fw.x * 1.8, abs(vWorldPos.x));

        if (axisX > 0.05) {
          color = mix(color, uColorX, axisX);
          alpha = max(alpha, axisX * 0.92);
        }
        if (axisZ > 0.05) {
          color = mix(color, uColorZ, axisZ);
          alpha = max(alpha, axisZ * 0.92);
        }

        if (alpha * fade < 0.015) discard;
        gl_FragColor = vec4(color, alpha * fade);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '__LunityInfiniteGrid';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function createGeometryForPrimitive(primitive: SceneNodeData['primitive']): THREE.BufferGeometry {
  switch (primitive) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 28, 18);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.35, 0.9, 8, 18);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 24);
    case 'plane':
      return new THREE.PlaneGeometry(1, 1);
    case 'torus':
      return new THREE.TorusGeometry(0.45, 0.16, 14, 28);
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function createMaterialForShading(
  node: SceneNodeData,
  shadingMode: ShadingMode,
  animatedShaders: THREE.ShaderMaterial[]
): THREE.Material {
  const mat = node.material ?? {
    color: '#cbd5e1',
    roughness: 0.5,
    metalness: 0.1,
    emissive: '#000000',
    emissiveIntensity: 0,
    wireframe: false,
  };

  if (shadingMode === 'normals') {
    return new THREE.MeshNormalMaterial({ wireframe: false });
  }
  if (shadingMode === 'albedo') {
    return new THREE.MeshBasicMaterial({ color: mat.color, wireframe: mat.wireframe });
  }
  if (shadingMode === 'wireframe') {
    return new THREE.MeshBasicMaterial({ color: mat.color, wireframe: true });
  }

  if (node.shader) {
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
    };
    for (const [k, raw] of Object.entries(node.shader.uniforms ?? {})) {
      if (typeof raw === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw)) {
        uniforms[k] = { value: new THREE.Color(raw) };
      } else if (Array.isArray(raw) && raw.length === 3) {
        uniforms[k] = { value: new THREE.Vector3(raw[0], raw[1], raw[2]) };
      } else {
        uniforms[k] = { value: raw };
      }
    }
    const shaderMat = new THREE.ShaderMaterial({
      vertexShader: node.shader.vertexShader,
      fragmentShader: node.shader.fragmentShader,
      uniforms,
      wireframe: mat.wireframe,
    });
    animatedShaders.push(shaderMat);
    return shaderMat;
  }

  return new THREE.MeshStandardMaterial({
    color: mat.color,
    roughness: mat.roughness,
    metalness: mat.metalness,
    emissive: mat.emissive,
    emissiveIntensity: mat.emissiveIntensity,
    wireframe: mat.wireframe,
  });
}

function buildCameraGizmo(node: SceneNodeData): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.28, 0.54),
    new THREE.MeshBasicMaterial({ color: '#4f8cff', wireframe: true })
  );
  body.userData.lunityNodeId = node.id;
  g.add(body);

  // Accurate Perspective Frustum Wireframe computed from FOV & 16:9 aspect
  const camCmp = node.components.find((c) => c.type === 'CameraComponent');
  const fovDeg = Number(camCmp?.props.fov ?? node.camera?.fov ?? 60);
  const nearZ = 0.45;
  const farZ = 3.2;
  const halfTan = Math.tan(((fovDeg * DEG2RAD) / 2));
  const aspect = 16 / 9;
  const nh = nearZ * halfTan;
  const nw = nh * aspect;
  const fh = farZ * halfTan;
  const fw = fh * aspect;

  const ntl = new THREE.Vector3(-nw, nh, -nearZ);
  const ntr = new THREE.Vector3(nw, nh, -nearZ);
  const nbl = new THREE.Vector3(-nw, -nh, -nearZ);
  const nbr = new THREE.Vector3(nw, -nh, -nearZ);
  const ftl = new THREE.Vector3(-fw, fh, -farZ);
  const ftr = new THREE.Vector3(fw, fh, -farZ);
  const fbl = new THREE.Vector3(-fw, -fh, -farZ);
  const fbr = new THREE.Vector3(fw, -fh, -farZ);

  const frustumPts = [
    ntl, ntr, ntr, nbr, nbr, nbl, nbl, ntl,
    ftl, ftr, ftr, fbr, fbr, fbl, fbl, ftl,
    ntl, ftl, ntr, ftr, nbl, fbl, nbr, fbr,
  ];
  const frustumGeo = new THREE.BufferGeometry().setFromPoints(frustumPts);
  const frustum = new THREE.LineSegments(
    frustumGeo,
    new THREE.LineBasicMaterial({ color: '#8cb8ff', transparent: true, opacity: 0.78 })
  );
  g.add(frustum);
  return g;
}

function buildLightGizmo(node: SceneNodeData): THREE.Group {
  const g = new THREE.Group();
  const color = node.light?.color ?? '#f5b942';
  const bulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color, wireframe: true })
  );
  bulb.userData.lunityNodeId = node.id;
  g.add(bulb);

  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.6)];
  const rayGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color }));
  g.add(ray);
  return g;
}

function buildColliderGizmos(
  node: SceneNodeData,
  showColliders: boolean,
  showJoints: boolean
): THREE.Group | null {
  const group = new THREE.Group();
  let hasAny = false;
  const solidMat = new THREE.LineBasicMaterial({
    color: '#3ddc97',
    transparent: true,
    opacity: 0.78,
  });
  const triggerMat = new THREE.LineBasicMaterial({
    color: '#f5b942',
    transparent: true,
    opacity: 0.88,
  });

  for (const cmp of node.components) {
    if (!cmp.enabled) continue;
    const mat = cmp.props.isTrigger ? triggerMat : solidMat;
    const off = Array.isArray(cmp.props.offset)
      ? (cmp.props.offset as number[])
      : [0, 0, 0];

    if (showColliders && cmp.type === 'BoxCollider') {
      const sz = Array.isArray(cmp.props.size) ? (cmp.props.size as number[]) : [1, 1, 1];
      const sx = Math.max(0.05, Number(sz[0]) || 1) / Math.max(0.05, Math.abs(node.transform.scale[0]) || 1);
      const sy = Math.max(0.05, Number(sz[1]) || 1) / Math.max(0.05, Math.abs(node.transform.scale[1]) || 1);
      const szNorm = Math.max(0.05, Number(sz[2]) || 1) / Math.max(0.05, Math.abs(node.transform.scale[2]) || 1);
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(sx * 1.02, sy * 1.02, szNorm * 1.02));
      const wire = new THREE.LineSegments(edges, mat);
      wire.position.set(Number(off[0]) || 0, Number(off[1]) || 0, Number(off[2]) || 0);
      group.add(wire);
      hasAny = true;
    } else if (showColliders && cmp.type === 'SphereCollider') {
      const r = Number(cmp.props.radius ?? 0.5);
      const edges = new THREE.EdgesGeometry(new THREE.SphereGeometry(r * 1.03, 14, 10));
      const wire = new THREE.LineSegments(edges, mat);
      wire.position.set(Number(off[0]) || 0, Number(off[1]) || 0, Number(off[2]) || 0);
      group.add(wire);
      hasAny = true;
    } else if (showColliders && cmp.type === 'CapsuleCollider') {
      const r = Number(cmp.props.radius ?? 0.4);
      const h = Math.max(0.2, Number(cmp.props.height ?? 1.8) - r * 2);
      const edges = new THREE.EdgesGeometry(new THREE.CapsuleGeometry(r * 1.03, h, 4, 12));
      const wire = new THREE.LineSegments(edges, mat);
      wire.position.set(Number(off[0]) || 0, Number(off[1]) || 0, Number(off[2]) || 0);
      group.add(wire);
      // Step-height visual ring
      const stepH = Number(cmp.props.stepHeight ?? 0.35);
      const ringGeo = new THREE.RingGeometry(r * 0.96, r * 1.08, 20);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -((h + r * 2) / 2) + stepH;
      group.add(ring);
      hasAny = true;
    } else if (showJoints && cmp.type === 'Joint') {
      const anchor = Array.isArray(cmp.props.anchor)
        ? (cmp.props.anchor as number[])
        : [0, 0, 0];
      const axis = Array.isArray(cmp.props.axis)
        ? (cmp.props.axis as number[])
        : [0, 1, 0];
      const jointType = String(cmp.props.jointType ?? 'hinge');

      const anchorPos = new THREE.Vector3(
        Number(anchor[0]) || 0,
        Number(anchor[1]) || 0,
        Number(anchor[2]) || 0
      );
      const axisDir = new THREE.Vector3(
        Number(axis[0]) || 0,
        Number(axis[1]) || 0,
        Number(axis[2]) || 0
      );
      if (axisDir.lengthSq() < 0.0001) axisDir.set(0, 1, 0);
      axisDir.normalize();

      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      sphere.position.copy(anchorPos);
      group.add(sphere);

      const arrow = new THREE.ArrowHelper(axisDir, anchorPos, 0.95, 0xf97316, 0.2, 0.12);
      group.add(arrow);

      if (jointType === 'hinge' || jointType === 'wheel' || jointType === 'lever') {
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.02, 8, 24),
          new THREE.MeshBasicMaterial({ color: '#f97316' })
        );
        torus.position.copy(anchorPos);
        torus.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axisDir);
        group.add(torus);
      } else if (jointType === 'spring') {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const a = t * Math.PI * 6;
          pts.push(new THREE.Vector3(Math.cos(a) * 0.14, t * 0.8, Math.sin(a) * 0.14).add(anchorPos));
        }
        const coil = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: '#c084fc' })
        );
        group.add(coil);
      }
      hasAny = true;
    } else if (cmp.type === 'AudioSourceComponent' && cmp.props.spatial !== false) {
      const minD = Math.max(0.25, Number(cmp.props.minDistance ?? 2));
      const maxD = Math.max(minD + 0.5, Math.min(25, Number(cmp.props.maxDistance ?? 12)));
      const inner = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.SphereGeometry(minD, 12, 8)),
        new THREE.LineBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.7 })
      );
      const outer = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.SphereGeometry(maxD, 14, 10)),
        new THREE.LineBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.25 })
      );
      group.add(inner);
      group.add(outer);
      hasAny = true;
    } else if (cmp.type === 'ParticleSystem') {
      const shape = String(cmp.props.shape ?? 'cone');
      const color = String(cmp.props.colorStart ?? '#f97316');
      const vfxMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
      const geo =
        shape === 'sphere'
          ? new THREE.SphereGeometry(0.6, 12, 8)
          : shape === 'box'
            ? new THREE.BoxGeometry(1.1, 0.7, 1.1)
            : shape === 'point'
              ? new THREE.OctahedronGeometry(0.25, 0)
              : new THREE.ConeGeometry(0.55, 1.2, 12);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geo), vfxMat);
      if (shape === 'cone') wire.position.y = 0.6;
      group.add(wire);
      hasAny = true;
    }
  }
  return hasAny ? group : null;
}

interface OrientationHudAxes {
  x: [number, number, number];
  y: [number, number, number];
  z: [number, number, number];
}

export const SceneViewportPanel: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const sceneDoc = useEditorStore((s) => s.scene);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const viewport = useEditorStore((s) => s.viewport);
  const physicsSettings = useEditorStore((s) => s.physicsSettings);
  const lightingState = useEditorStore((s) => s.lightingState);
  const theme = useEditorStore((s) => s.settings.theme);

  const selectNode = useEditorStore((s) => s.selectNode);
  const setViewportPatch = useEditorStore((s) => s.setViewportPatch);
  const setNodeTransformLive = useEditorStore((s) => s.setNodeTransformLive);
  const commitNodeTransform = useEditorStore((s) => s.commitNodeTransform);
  const requestFocusSelected = useEditorStore((s) => s.requestFocusSelected);
  const requestOrientationPreset = useEditorStore((s) => s.requestOrientationPreset);
  const instantiateAssetInScene = useEditorStore((s) => s.instantiateAssetInScene);
  const applyShaderAssetToNode = useEditorStore((s) => s.applyShaderAssetToNode);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);
  const duplicateSelectedNodes = useEditorStore((s) => s.duplicateSelectedNodes);
  const deleteSelectedNodes = useEditorStore((s) => s.deleteSelectedNodes);

  const [assetDragOver, setAssetDragOver] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [hudAxes, setHudAxes] = useState<OrientationHudAxes>({
    x: [1, 0, 0],
    y: [0, 1, 0],
    z: [0, 0, 1],
  });
  const [flyActive, setFlyActive] = useState(false);

  // Refs holding live Three/Lumina instances across React updates
  const engineRef = useRef<{
    luminaRenderer: LuminaRenderer;
    luminaScene: LuminaScene;
    perspCam: THREE.PerspectiveCamera;
    orthoCam: THREE.OrthographicCamera;
    activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    controls: TransformControls;
    gridMesh: THREE.Mesh;
    contentGroup: THREE.Group;
    gizmoGroup: THREE.Group;
    selectionHelper: THREE.BoxHelper | null;
    nodeObjectMap: Map<string, THREE.Object3D>;
    animatedShaders: THREE.ShaderMaterial[];
    pivot: THREE.Vector3;
    yaw: number;
    pitch: number;
    distance: number;
    isDraggingGizmo: boolean;
    dragStartTransform: {
      nodeId: string;
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    } | null;
  } | null>(null);

  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const selectedRef = useRef(selectedNodeIds);
  selectedRef.current = selectedNodeIds;
  const sceneDocRef = useRef(sceneDoc);
  sceneDocRef.current = sceneDoc;

  // Mount LuminaEngine Renderer + Scene + Camera Controller + TransformControls
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = Math.max(container.clientWidth, 64);
    const height = Math.max(container.clientHeight, 64);

    const luminaRenderer = new LuminaRenderer(canvas, {
      width,
      height,
      autoResize: false,
      antialias: true,
      shadows: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      exposure: 1.05,
    });

    const luminaScene = new LuminaScene('LunityEditorScene', {
      threeScene: luminaRenderer.scene ?? undefined,
      background: '#161b26',
    });

    const perspCam = new THREE.PerspectiveCamera(58, width / height, 0.1, 1200);
    const orthoSize = 10;
    const aspect = width / height;
    const orthoCam = new THREE.OrthographicCamera(
      (-orthoSize * aspect) / 2,
      (orthoSize * aspect) / 2,
      orthoSize / 2,
      -orthoSize / 2,
      -500,
      1200
    );

    const pivot = new THREE.Vector3(0, 0.5, 0);
    let yaw = Math.PI * 0.22;
    let pitch = -0.38;
    let distance = 11.5;

    const updateCameraPose = (
      cam: THREE.PerspectiveCamera | THREE.OrthographicCamera,
      pv: THREE.Vector3,
      y: number,
      p: number,
      dist: number
    ) => {
      const clampedPitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, p));
      const cosP = Math.cos(clampedPitch);
      const offset = new THREE.Vector3(
        Math.sin(y) * cosP * dist,
        -Math.sin(clampedPitch) * dist,
        Math.cos(y) * cosP * dist
      );
      cam.position.copy(pv).add(offset);
      cam.lookAt(pv);
      if (cam instanceof THREE.OrthographicCamera) {
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        const asp = w / h;
        const halfH = Math.max(1.2, dist * 0.45);
        cam.left = -halfH * asp;
        cam.right = halfH * asp;
        cam.top = halfH;
        cam.bottom = -halfH;
        cam.updateProjectionMatrix();
      }
    };

    updateCameraPose(perspCam, pivot, yaw, pitch, distance);
    updateCameraPose(orthoCam, pivot, yaw, pitch, distance);

    // Base studio lighting so objects are always readable even if user removes all lights
    const editorHemi = new THREE.HemisphereLight('#d6e4ff', '#242b3a', 0.65);
    editorHemi.name = '__LunityEditorHemi';
    luminaScene.threeScene.add(editorHemi);

    const gridMesh = createInfiniteGridMesh();
    luminaScene.threeScene.add(gridMesh);

    const contentGroup = new THREE.Group();
    contentGroup.name = '__LunitySceneContent';
    luminaScene.threeScene.add(contentGroup);

    const gizmoGroup = new THREE.Group();
    gizmoGroup.name = '__LunitySceneGizmos';
    luminaScene.threeScene.add(gizmoGroup);

    const controls = new TransformControls(perspCam, luminaRenderer.domElement);
    controls.setSize(0.85);
    const controlsHelper = controls.getHelper();
    luminaScene.threeScene.add(controlsHelper);

    const state = {
      luminaRenderer,
      luminaScene,
      perspCam,
      orthoCam,
      activeCam: perspCam as THREE.PerspectiveCamera | THREE.OrthographicCamera,
      controls,
      gridMesh,
      contentGroup,
      gizmoGroup,
      selectionHelper: null as THREE.BoxHelper | null,
      nodeObjectMap: new Map<string, THREE.Object3D>(),
      animatedShaders: [] as THREE.ShaderMaterial[],
      pivot,
      yaw,
      pitch,
      distance,
      isDraggingGizmo: false,
      dragStartTransform: null as {
        nodeId: string;
        position: [number, number, number];
        rotation: [number, number, number];
        scale: [number, number, number];
      } | null,
    };
    engineRef.current = state;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    // TransformControls drag lifecycle → live update + single Undo commit
    controls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as unknown as { value: boolean }).value);
      state.isDraggingGizmo = dragging;
      const obj = controls.object;
      const nodeId = obj?.userData.lunityNodeId as string | undefined;

      if (dragging && obj && nodeId) {
        const node = sceneDocRef.current.nodes.find((n) => n.id === nodeId);
        if (node) {
          state.dragStartTransform = {
            nodeId,
            position: [...node.transform.position],
            rotation: [...node.transform.rotation],
            scale: [...node.transform.scale],
          };
        }
      } else if (!dragging && obj && state.dragStartTransform) {
        const after = {
          position: roundVec3([obj.position.x, obj.position.y, obj.position.z]),
          rotation: radToDegTuple([obj.rotation.x, obj.rotation.y, obj.rotation.z]),
          scale: roundVec3([obj.scale.x, obj.scale.y, obj.scale.z]),
        };
        commitNodeTransform(state.dragStartTransform.nodeId, state.dragStartTransform, after);
        state.dragStartTransform = null;
      }
    });

    controls.addEventListener('objectChange', () => {
      const obj = controls.object;
      if (!obj || !state.isDraggingGizmo) return;
      const nodeId = obj.userData.lunityNodeId as string | undefined;
      if (!nodeId) return;

      const vp = viewportRef.current;

      // Surface Snap: project object down onto other scene geometry
      if (vp.surfaceSnap && vp.tool === 'move') {
        const downRay = new THREE.Raycaster(
          new THREE.Vector3(obj.position.x, obj.position.y + 50, obj.position.z),
          new THREE.Vector3(0, -1, 0)
        );
        const others: THREE.Object3D[] = [];
        state.nodeObjectMap.forEach((other, id) => {
          if (id !== nodeId) others.push(other);
        });
        const hits = downRay.intersectObjects(others, true);
        if (hits.length > 0) {
          obj.position.y = hits[0].point.y;
        }
      }

      // Vertex Snap (V key held): snap to nearest vertex of other meshes
      if (vp.vertexSnapActive && vp.tool === 'move') {
        const candidates: Array<{ x: number; y: number; z: number }> = [];
        const tmpV = new THREE.Vector3();
        state.nodeObjectMap.forEach((other, id) => {
          if (id === nodeId) return;
          other.traverse((child) => {
            if (child instanceof THREE.Mesh && child.geometry) {
              const posAttr = child.geometry.getAttribute('position');
              if (!posAttr) return;
              const step = Math.max(1, Math.floor(posAttr.count / 96));
              for (let i = 0; i < posAttr.count; i += step) {
                tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
                candidates.push({ x: tmpV.x, y: tmpV.y, z: tmpV.z });
              }
            }
          });
        });
        const nearest = findNearestVertex(
          { x: obj.position.x, y: obj.position.y, z: obj.position.z },
          candidates,
          2.0
        );
        if (nearest) {
          obj.position.set(nearest.x, nearest.y, nearest.z);
        }
      }

      // Grid / Angle / Scale Snapping
      if (vp.snapEnabled) {
        if (vp.tool === 'move') {
          const snapped = snapVec3([obj.position.x, obj.position.y, obj.position.z], vp.gridSnap);
          obj.position.set(snapped[0], snapped[1], snapped[2]);
        } else if (vp.tool === 'rotate') {
          const deg = radToDegTuple([obj.rotation.x, obj.rotation.y, obj.rotation.z]);
          const snappedDeg = snapVec3(deg, vp.angleSnap);
          const rad = degToRadTuple(snappedDeg);
          obj.rotation.set(rad[0], rad[1], rad[2]);
        } else if (vp.tool === 'scale') {
          const snapped = snapVec3([obj.scale.x, obj.scale.y, obj.scale.z], vp.scaleSnap);
          obj.scale.set(
            Math.max(0.05, snapped[0]),
            Math.max(0.05, snapped[1]),
            Math.max(0.05, snapped[2])
          );
        }
      }

      if (state.selectionHelper) {
        state.selectionHelper.update();
      }

      setNodeTransformLive(nodeId, {
        position: roundVec3([obj.position.x, obj.position.y, obj.position.z]),
        rotation: radToDegTuple([obj.rotation.x, obj.rotation.y, obj.rotation.z]),
        scale: roundVec3([obj.scale.x, obj.scale.y, obj.scale.z]),
      });
    });

    // --- Unity Camera Navigation (RMB+WASD/QE Flythrough + Alt+RMB Zoom + Alt+LMB Orbit + MMB Pan + Wheel Zoom) ---
    let navMode: 'none' | 'fly' | 'orbit' | 'pan' | 'dolly' = 'none';
    let lastX = 0;
    let lastY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let rmbStartX = 0;
    let rmbStartY = 0;
    let flyLookCaptured = false;
    let flyInteracted = false;
    let expectWarp: { x: number; y: number; at: number } | null = null;
    let warpInFlight = false;
    const pressedKeys = new Set<string>();
    const nativeCursor = createNativeCursorBridge();

    const beginFlyCapture = () => {
      if (flyLookCaptured) return;
      flyLookCaptured = true;
      canvas.style.cursor = 'none';
      const rect = canvas.getBoundingClientRect();
      const cx = Math.round(rect.left + rect.width * 0.5);
      const cy = Math.round(rect.top + rect.height * 0.5);

      if (nativeCursor.isAvailable?.()) {
        lastX = cx;
        lastY = cy;
        expectWarp = { x: cx, y: cy, at: performance.now() };
        void nativeCursor.capture({ hideCursor: true, centerX: cx, centerY: cy });
      } else if (typeof canvas.requestPointerLock === 'function') {
        try {
          const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Fallback to regular window mousemove deltas
        }
      }
    };

    const endFlyCapture = (restorePos = true) => {
      if (!flyLookCaptured) return;
      flyLookCaptured = false;
      expectWarp = null;
      warpInFlight = false;
      canvas.style.cursor = '';

      if (nativeCursor.isAvailable?.()) {
        if (restorePos && nativeCursor.warp) {
          void nativeCursor.warp(rmbStartX, rmbStartY);
        }
        void nativeCursor.release({ showCursor: true });
      }
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore exitPointerLock errors
        }
      }
    };

    const openSceneContextMenu = (clientX: number, clientY: number) => {
      const store = useEditorStore.getState();
      const hasSel = store.selectedNodeIds.length > 0;
      const primaryId = store.selectedNodeIds[0] ?? null;

      setContextMenu({
        x: clientX,
        y: clientY,
        items: [
          {
            label: 'Focus Selected',
            shortcut: 'F',
            disabled: !hasSel,
            onClick: () => requestFocusSelected(),
          },
          {
            label: 'Align Selected With View',
            disabled: !primaryId,
            onClick: () => {
              if (!primaryId) return;
              const cam = state.activeCam;
              const pos = roundVec3([cam.position.x, cam.position.y, cam.position.z]);
              const rot = radToDegTuple([cam.rotation.x, cam.rotation.y, cam.rotation.z]);
              const node = useEditorStore.getState().scene.nodes.find((n) => n.id === primaryId);
              if (node) {
                commitNodeTransform(primaryId, node.transform, {
                  position: pos,
                  rotation: rot,
                  scale: node.transform.scale,
                });
              }
            },
          },
          { type: 'separator' },
          {
            label: 'Create Empty',
            onClick: () => createSceneNode('empty'),
          },
          {
            label: '3D Object',
            children: [
              { label: 'Cube', onClick: () => createSceneNode('box') },
              { label: 'Sphere', onClick: () => createSceneNode('sphere') },
              { label: 'Capsule', onClick: () => createSceneNode('capsule') },
              { label: 'Cylinder', onClick: () => createSceneNode('cylinder') },
              { label: 'Cone', onClick: () => createSceneNode('cone') },
              { label: 'Plane', onClick: () => createSceneNode('plane') },
              { label: 'Torus', onClick: () => createSceneNode('torus') },
            ],
          },
          {
            label: 'Light',
            children: [
              { label: 'Directional Light', onClick: () => createSceneNode('light') },
              { label: 'Point Light', onClick: () => createSceneNode('point-light') },
              { label: 'Spot Light', onClick: () => createSceneNode('spot-light') },
            ],
          },
          { label: 'Camera', onClick: () => createSceneNode('camera') },
          { label: 'Audio Source', onClick: () => createSceneNode('audio') },
          { type: 'separator' },
          {
            label: 'Duplicate',
            shortcut: 'Ctrl+D',
            disabled: !hasSel,
            onClick: () => duplicateSelectedNodes(),
          },
          {
            label: 'Delete',
            shortcut: 'Del',
            danger: true,
            disabled: !hasSel,
            onClick: () => deleteSelectedNodes(),
          },
        ],
      });
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerDown = (e: MouseEvent) => {
      if (state.isDraggingGizmo) return;
      setContextMenu(null);
      lastX = e.clientX;
      lastY = e.clientY;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;

      if (e.button === 2 && e.altKey) {
        // Unity Alt + RMB = Smooth Dolly Zoom
        navMode = 'dolly';
        rmbStartX = e.clientX;
        rmbStartY = e.clientY;
        flyInteracted = true;
      } else if (e.button === 2) {
        // Unity RMB = Flythrough Mode (Free-look + WASD/QE + Wheel Speed)
        navMode = 'fly';
        rmbStartX = e.clientX;
        rmbStartY = e.clientY;
        flyInteracted = false;
        setFlyActive(true);
      } else if (e.button === 1 || (e.button === 0 && viewportRef.current.tool === 'hand' && !e.altKey)) {
        navMode = 'pan';
      } else if (e.button === 0 && e.altKey) {
        navMode = 'orbit';
      }
    };

    const onPointerMove = (e: MouseEvent) => {
      if (navMode === 'none') return;

      let dx = 0;
      let dy = 0;

      if (navMode === 'fly' && document.pointerLockElement === canvas) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (navMode === 'fly' && flyLookCaptured && nativeCursor.isAvailable?.()) {
        const now = performance.now();
        if (expectWarp) {
          if (Math.hypot(e.clientX - expectWarp.x, e.clientY - expectWarp.y) <= 6) {
            lastX = e.clientX;
            lastY = e.clientY;
            expectWarp = null;
            warpInFlight = false;
            return;
          }
          if (now - expectWarp.at > 150) {
            expectWarp = null;
            warpInFlight = false;
          }
        }
        dx = e.clientX - lastX;
        dy = e.clientY - lastY;
        if (Math.abs(dx) > 350 || Math.abs(dy) > 350) {
          dx = e.movementX || 0;
          dy = e.movementY || 0;
        }
        lastX = e.clientX;
        lastY = e.clientY;

        const rect = canvas.getBoundingClientRect();
        const mx = Math.min(60, rect.width * 0.22);
        const my = Math.min(60, rect.height * 0.22);
        if (
          !warpInFlight &&
          nativeCursor.warp &&
          (e.clientX < rect.left + mx ||
            e.clientX > rect.right - mx ||
            e.clientY < rect.top + my ||
            e.clientY > rect.bottom - my)
        ) {
          const cx = Math.round(rect.left + rect.width * 0.5);
          const cy = Math.round(rect.top + rect.height * 0.5);
          expectWarp = { x: cx, y: cy, at: now };
          warpInFlight = true;
          void nativeCursor.warp(cx, cy);
        }
      } else {
        dx = e.clientX - lastX;
        dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
      }

      if (navMode === 'orbit') {
        state.yaw -= dx * 0.0065;
        state.pitch = Math.max(
          -Math.PI / 2 + 0.03,
          Math.min(Math.PI / 2 - 0.03, state.pitch - dy * 0.0065)
        );
        updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
      } else if (navMode === 'dolly') {
        // Unity Alt + RMB drag right/down zooms in, left/up zooms out
        const zoomDelta = (dx + dy) * 0.0055;
        state.distance = Math.max(1.0, Math.min(350, state.distance * Math.exp(-zoomDelta)));
        updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
      } else if (navMode === 'fly') {
        if (!flyInteracted && Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) >= 3) {
          flyInteracted = true;
          beginFlyCapture();
        }
        if (flyInteracted) {
          // Rotate camera in place around camera position
          const camPos = state.activeCam.position.clone();
          state.yaw -= dx * 0.0048;
          state.pitch = Math.max(
            -Math.PI / 2 + 0.03,
            Math.min(Math.PI / 2 - 0.03, state.pitch - dy * 0.0048)
          );
          const cosP = Math.cos(state.pitch);
          const forward = new THREE.Vector3(
            -Math.sin(state.yaw) * cosP,
            Math.sin(state.pitch),
            -Math.cos(state.yaw) * cosP
          ).normalize();
          state.pivot.copy(camPos).addScaledVector(forward, state.distance);
          updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
        }
      } else if (navMode === 'pan') {
        const panScale = Math.max(0.002, state.distance * 0.0014);
        const right = new THREE.Vector3().setFromMatrixColumn(state.activeCam.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(state.activeCam.matrixWorld, 1);
        state.pivot.addScaledVector(right, -dx * panScale);
        state.pivot.addScaledVector(up, dy * panScale);
        updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
      }
    };

    const onPointerUp = (e: MouseEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      const prevMode = navMode;
      const wasNav = navMode !== 'none';
      const didFlyInteract = flyInteracted;
      if (navMode === 'fly') {
        setFlyActive(false);
        endFlyCapture(true);
      }
      navMode = 'none';
      flyInteracted = false;

      // Quick RMB click (without flying/dragging) opens Unity Scene Context Menu
      if (e.button === 2 && prevMode === 'fly' && !didFlyInteract && moved < 4) {
        openSceneContextMenu(e.clientX, e.clientY);
        return;
      }

      // Click-to-select in 3D via raycasting
      if (e.button === 0 && !wasNav && !state.isDraggingGizmo && moved < 5) {
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, state.activeCam);

        const pickTargets: THREE.Object3D[] = [
          ...state.contentGroup.children,
          ...state.gizmoGroup.children,
        ];
        const hits = raycaster.intersectObjects(pickTargets, true);
        let pickedId: string | null = null;
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur) {
            if (typeof cur.userData.lunityNodeId === 'string') {
              const candidateId = cur.userData.lunityNodeId;
              const nodeMeta = sceneDocRef.current.nodes.find((n) => n.id === candidateId);
              if (!nodeMeta?.locked) {
                pickedId = candidateId;
              }
              break;
            }
            cur = cur.parent;
          }
          if (pickedId) break;
        }
        selectNode(pickedId, e.ctrlKey || e.metaKey);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (navMode === 'fly') {
        const nextSpeed = Math.max(
          1,
          Math.min(60, viewportRef.current.flySpeed * (e.deltaY < 0 ? 1.18 : 0.85))
        );
        setViewportPatch({ flySpeed: Math.round(nextSpeed * 10) / 10 });
        return;
      }
      const zoomFactor = e.deltaY > 0 ? 1.12 : 0.89;
      state.distance = Math.max(1.0, Math.min(350, state.distance * zoomFactor));
      updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (useEditorStore.getState().playState !== 'edit' || Boolean(document.pointerLockElement)) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (inInput) return;

      const code = e.code;
      pressedKeys.add(code);

      if (code === 'KeyV') {
        setViewportPatch({ vertexSnapActive: true });
      }

      if (navMode !== 'fly' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (code === 'KeyQ') setViewportPatch({ tool: 'hand' });
        else if (code === 'KeyW') setViewportPatch({ tool: 'move' });
        else if (code === 'KeyE') setViewportPatch({ tool: 'rotate' });
        else if (code === 'KeyR') setViewportPatch({ tool: 'scale' });
        else if (code === 'KeyX')
          setViewportPatch({
            space: viewportRef.current.space === 'world' ? 'local' : 'world',
          });
        else if (code === 'KeyF') requestFocusSelected();
        else if (code === 'Digit5')
          setViewportPatch({
            projection:
              viewportRef.current.projection === 'perspective' ? 'orthographic' : 'perspective',
          });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
      if (e.code === 'KeyV') {
        setViewportPatch({ vertexSnapActive: false });
      }
    };

    const onBlur = () => {
      pressedKeys.clear();
      if (navMode === 'fly') {
        setFlyActive(false);
        endFlyCapture(false);
      }
      navMode = 'none';
      flyInteracted = false;
    };

    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // ResizeObserver for smooth Dock Panel resizing
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 32);
      const h = Math.max(Math.floor(entry.contentRect.height), 32);
      luminaRenderer.setSize(w, h);
      perspCam.aspect = w / h;
      perspCam.updateProjectionMatrix();
      updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
    });
    resizeObserver.observe(container);

    // Render loop + Fly camera WASD/Q/E integration + Orientation HUD projection
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;
    const invQuat = new THREE.Quaternion();
    const axX = new THREE.Vector3();
    const axY = new THREE.Vector3();
    const axZ = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (navMode === 'fly') {
        const boost = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight') ? 2.5 : 1.0;
        const speed = viewportRef.current.flySpeed * boost * dt;
        const forward = new THREE.Vector3();
        state.activeCam.getWorldDirection(forward);
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const move = new THREE.Vector3();

        if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) move.add(forward);
        if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) move.sub(forward);
        if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) move.add(right);
        if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) move.sub(right);
        if (pressedKeys.has('KeyE')) move.add(up);
        if (pressedKeys.has('KeyQ')) move.sub(up);

        if (move.lengthSq() > 0) {
          if (!flyInteracted) {
            flyInteracted = true;
            beginFlyCapture();
          }
          move.normalize().multiplyScalar(speed);
          state.pivot.add(move);
          updateCameraPose(state.activeCam, state.pivot, state.yaw, state.pitch, state.distance);
        }
      }

      for (const sm of state.animatedShaders) {
        if (sm.uniforms.uTime) {
          sm.uniforms.uTime.value = now * 0.001;
        }
      }

      luminaRenderer.render(luminaScene.threeScene, state.activeCam);

      // Update Orientation Gizmo HUD at ~20Hz to avoid excessive React re-renders
      hudTick += 1;
      if (hudTick % 3 === 0) {
        invQuat.copy(state.activeCam.quaternion).invert();
        axX.set(1, 0, 0).applyQuaternion(invQuat);
        axY.set(0, 1, 0).applyQuaternion(invQuat);
        axZ.set(0, 0, 1).applyQuaternion(invQuat);
        setHudAxes({
          x: [axX.x, axX.y, axX.z],
          y: [axY.x, axY.y, axY.z],
          z: [axZ.x, axZ.y, axZ.z],
        });
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      endFlyCapture(false);
      resizeObserver.disconnect();
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.detach();
      controls.dispose();
      luminaRenderer.dispose();
      engineRef.current = null;
    };
  }, [commitNodeTransform, requestFocusSelected, selectNode, setNodeTransformLive, setViewportPatch]);

  // Sync Scene Nodes, Shading Mode, Gizmos, and Selection Helper
  useEffect(() => {
    const st = engineRef.current;
    if (!st) return;

    // Update background, fog, tone mapping, and exposure from Lighting & Post-FX stack
    st.luminaScene.setBackground(theme === 'light' ? '#dce3ef' : lightingState.bgColor);
    st.luminaScene.setFog(
      lightingState.fogEnabled
        ? new THREE.Fog(lightingState.fogColor, lightingState.fogNear, lightingState.fogFar)
        : null
    );
    st.luminaRenderer.renderer.toneMapping = getThreeToneMapping(
      lightingState.postProcessing.toneMapping
    );
    st.luminaRenderer.renderer.toneMappingExposure = lightingState.postProcessing.enabled
      ? lightingState.postProcessing.exposure
      : 1.0;
    st.gridMesh.visible = viewport.showGrid;

    // Clear previous content & gizmos
    while (st.contentGroup.children.length > 0) {
      st.contentGroup.remove(st.contentGroup.children[0]);
    }
    while (st.gizmoGroup.children.length > 0) {
      st.gizmoGroup.remove(st.gizmoGroup.children[0]);
    }
    if (st.selectionHelper) {
      st.luminaScene.threeScene.remove(st.selectionHelper);
      st.selectionHelper.dispose();
      st.selectionHelper = null;
    }
    st.nodeObjectMap.clear();
    st.animatedShaders = [];

    // Build Three.js scene objects for every SceneNodeData
    for (const node of sceneDoc.nodes) {
      if (!node.active || !node.visible) continue;

      const rootObj = new THREE.Group();
      rootObj.name = node.name;
      rootObj.userData.lunityNodeId = node.id;
      rootObj.position.set(...node.transform.position);
      rootObj.rotation.set(
        node.transform.rotation[0] * DEG2RAD,
        node.transform.rotation[1] * DEG2RAD,
        node.transform.rotation[2] * DEG2RAD
      );
      rootObj.scale.set(...node.transform.scale);

      const hasCustomMesh = Boolean(node.luAsset?.meshData?.positions?.length);
      if (node.primitive || hasCustomMesh) {
        const geo = hasCustomMesh
          ? buildGeometryFromMeshData(node.luAsset!.meshData!)
          : createGeometryForPrimitive(node.primitive);
        const mat = createMaterialForShading(node, viewport.shadingMode, st.animatedShaders);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.lunityNodeId = node.id;
        rootObj.add(mesh);

        if (viewport.shadingMode === 'shaded-wireframe') {
          const wire = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({
              color: '#8cb8ff',
              wireframe: true,
              transparent: true,
              opacity: 0.35,
            })
          );
          wire.scale.setScalar(1.003);
          rootObj.add(wire);
        }
      }

      if (node.light) {
        let lightObj: THREE.Light;
        if (node.light.kind === 'point') {
          lightObj = new THREE.PointLight(
            node.light.color,
            node.light.intensity,
            node.light.range ?? 30
          );
        } else if (node.light.kind === 'spot') {
          lightObj = new THREE.SpotLight(
            node.light.color,
            node.light.intensity,
            node.light.range ?? 40
          );
        } else if (node.light.kind === 'hemisphere') {
          lightObj = new THREE.HemisphereLight(node.light.color, '#222834', node.light.intensity);
        } else {
          const dir = new THREE.DirectionalLight(node.light.color, node.light.intensity);
          dir.castShadow = node.light.castShadow;
          dir.shadow.mapSize.set(1024, 1024);
          dir.shadow.camera.left = -20;
          dir.shadow.camera.right = 20;
          dir.shadow.camera.top = 20;
          dir.shadow.camera.bottom = -20;
          lightObj = dir;
        }
        rootObj.add(lightObj);
      }

      if (viewport.showGizmos) {
        if (node.camera) {
          rootObj.add(buildCameraGizmo(node));
        }
        if (node.light) {
          rootObj.add(buildLightGizmo(node));
        }
        const colGizmo = buildColliderGizmos(
          node,
          physicsSettings.debugShowColliders,
          physicsSettings.debugShowJoints
        );
        if (colGizmo) {
          rootObj.add(colGizmo);
        }
        if (physicsSettings.debugShowBroadphase && node.primitive) {
          const bpEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.12, 1.12, 1.12));
          rootObj.add(
            new THREE.LineSegments(
              bpEdges,
              new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.35 })
            )
          );
        }
      }

      st.nodeObjectMap.set(node.id, rootObj);
    }

    // Wire true parent-child hierarchy in 3D scene graph
    for (const node of sceneDoc.nodes) {
      const obj = st.nodeObjectMap.get(node.id);
      if (!obj) continue;
      const parentObj = node.parentId ? st.nodeObjectMap.get(node.parentId) : null;
      if (parentObj && parentObj !== obj) {
        parentObj.add(obj);
      } else {
        st.contentGroup.add(obj);
      }
    }

    // Attach TransformControls & Selection BoxHelper to primary selected node
    const primaryId = selectedNodeIds[0];
    const primaryObj = primaryId ? st.nodeObjectMap.get(primaryId) ?? null : null;

    if (primaryObj && viewport.tool !== 'hand') {
      st.controls.attach(primaryObj);
      st.controls.setMode(
        viewport.tool === 'rotate'
          ? 'rotate'
          : viewport.tool === 'scale'
            ? 'scale'
            : 'translate'
      );
      st.controls.setSpace(viewport.space);
      st.controls.getHelper().visible = true;
    } else {
      st.controls.detach();
      st.controls.getHelper().visible = false;
    }

    if (primaryObj && viewport.showGizmos) {
      const helper = new THREE.BoxHelper(primaryObj, '#4f8cff');
      st.selectionHelper = helper;
      st.luminaScene.threeScene.add(helper);
    }
  }, [
    sceneDoc,
    selectedNodeIds,
    viewport.shadingMode,
    viewport.showGrid,
    viewport.showGizmos,
    viewport.tool,
    viewport.space,
    physicsSettings.debugShowColliders,
    physicsSettings.debugShowJoints,
    physicsSettings.debugShowBroadphase,
    lightingState,
    theme,
  ]);

  // Switch Perspective <-> Orthographic projection
  useEffect(() => {
    const st = engineRef.current;
    if (!st) return;
    const nextCam = viewport.projection === 'orthographic' ? st.orthoCam : st.perspCam;
    if (st.activeCam !== nextCam) {
      nextCam.position.copy(st.activeCam.position);
      nextCam.quaternion.copy(st.activeCam.quaternion);
      if (nextCam instanceof THREE.OrthographicCamera && containerRef.current) {
        const w = Math.max(containerRef.current.clientWidth, 1);
        const h = Math.max(containerRef.current.clientHeight, 1);
        const asp = w / h;
        const halfH = Math.max(1.2, st.distance * 0.45);
        nextCam.left = -halfH * asp;
        nextCam.right = halfH * asp;
        nextCam.top = halfH;
        nextCam.bottom = -halfH;
        nextCam.updateProjectionMatrix();
      }
      st.activeCam = nextCam;
      st.controls.camera = nextCam;
    }
  }, [viewport.projection]);

  // Handle Focus Selected (F key or double-click in Hierarchy)
  useEffect(() => {
    const st = engineRef.current;
    if (!st || viewport.focusToken === 0) return;
    const primaryId = selectedNodeIds[0];
    const targetObj = primaryId ? st.nodeObjectMap.get(primaryId) : null;

    if (targetObj) {
      const box = new THREE.Box3().setFromObject(targetObj);
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      if (!box.isEmpty()) {
        box.getCenter(center);
        box.getBoundingSphere(sphere);
      } else {
        center.copy(targetObj.position);
        sphere.radius = 1;
      }
      st.pivot.copy(center);
      st.distance = computeFocusDistance(sphere.radius, 58);
    } else {
      st.pivot.set(0, 0.5, 0);
      st.distance = 11.5;
    }

    const cosP = Math.cos(st.pitch);
    const offset = new THREE.Vector3(
      Math.sin(st.yaw) * cosP * st.distance,
      -Math.sin(st.pitch) * st.distance,
      Math.cos(st.yaw) * cosP * st.distance
    );
    st.activeCam.position.copy(st.pivot).add(offset);
    st.activeCam.lookAt(st.pivot);
  }, [viewport.focusToken, selectedNodeIds]);

  // Handle Orientation Gizmo Presets (Top / Front / Right / Iso)
  useEffect(() => {
    const st = engineRef.current;
    const req = viewport.orientationRequest;
    if (!st || !req) return;
    const dir = new THREE.Vector3(...getOrientationVector(req.preset)).normalize();
    st.yaw = Math.atan2(dir.x, dir.z);
    st.pitch = -Math.asin(Math.max(-0.99, Math.min(0.99, dir.y)));
    const cosP = Math.cos(st.pitch);
    const offset = new THREE.Vector3(
      Math.sin(st.yaw) * cosP * st.distance,
      -Math.sin(st.pitch) * st.distance,
      Math.cos(st.yaw) * cosP * st.distance
    );
    st.activeCam.position.copy(st.pivot).add(offset);
    st.activeCam.lookAt(st.pivot);
  }, [viewport.orientationRequest]);

  const toolButtons: Array<{ id: ViewportTool; label: string; icon: React.ReactNode }> = [
    { id: 'hand', label: 'Hand (Q)', icon: <Hand size={13} /> },
    { id: 'move', label: 'Move (W)', icon: <Move size={13} /> },
    { id: 'rotate', label: 'Rotate (E)', icon: <RotateCw size={13} /> },
    { id: 'scale', label: 'Scale (R)', icon: <Scaling size={13} /> },
  ];

  const orientationButtons: Array<{
    preset: OrientationPreset;
    label: string;
    vec: [number, number, number];
    color: string;
  }> = (
    [
      { preset: 'right', label: 'X', vec: hudAxes.x, color: '#ef4444' },
      {
        preset: 'left',
        label: '-X',
        vec: [-hudAxes.x[0], -hudAxes.x[1], -hudAxes.x[2]],
        color: '#991b1b',
      },
      { preset: 'top', label: 'Y', vec: hudAxes.y, color: '#3ddc97' },
      {
        preset: 'bottom',
        label: '-Y',
        vec: [-hudAxes.y[0], -hudAxes.y[1], -hudAxes.y[2]],
        color: '#166534',
      },
      { preset: 'front', label: 'Z', vec: hudAxes.z, color: '#4f8cff' },
      {
        preset: 'back',
        label: '-Z',
        vec: [-hudAxes.z[0], -hudAxes.z[1], -hudAxes.z[2]],
        color: '#1e3a8a',
      },
    ] as Array<{
      preset: OrientationPreset;
      label: string;
      vec: [number, number, number];
      color: string;
    }>
  ).sort((a, b) => a.vec[2] - b.vec[2]);

  return (
    <div className="scene-viewport-wrap">
      {/* Top Scene Overlay Toolbar */}
      <div className="panel-toolbar scene-toolbar">
        <div className="scene-toolbar-group">
          {toolButtons.map((btn) => (
            <button
              key={btn.id}
              className={`icon-btn ${viewport.tool === btn.id ? 'primary' : ''}`}
              title={btn.label}
              onClick={() => setViewportPatch({ tool: btn.id })}
            >
              {btn.icon}
            </button>
          ))}

          <div className="toolbar-divider" />

          <button
            className="icon-btn"
            title="Toggle Local / Global Space (X)"
            onClick={() =>
              setViewportPatch({ space: viewport.space === 'world' ? 'local' : 'world' })
            }
          >
            <Compass size={12} />
            <span>{viewport.space === 'world' ? 'Global' : 'Local'}</span>
          </button>

          <button
            className="icon-btn"
            title="Toggle Pivot / Center"
            onClick={() =>
              setViewportPatch({
                pivotMode: viewport.pivotMode === 'pivot' ? 'center' : 'pivot',
              })
            }
          >
            <span>{viewport.pivotMode === 'pivot' ? 'Pivot' : 'Center'}</span>
          </button>

          <div className="toolbar-divider" />

          <button
            className={`icon-btn ${viewport.snapEnabled ? 'primary' : ''}`}
            title="Toggle Grid / Angle Snapping"
            onClick={() => setViewportPatch({ snapEnabled: !viewport.snapEnabled })}
          >
            <Magnet size={12} />
            <span>Snap</span>
          </button>

          {viewport.snapEnabled && (
            <select
              className="select-compact"
              value={viewport.gridSnap}
              onChange={(e) => setViewportPatch({ gridSnap: Number(e.target.value) })}
              title="Grid Snap Step"
            >
              <option value={0.25}>0.25m</option>
              <option value={0.5}>0.5m</option>
              <option value={1}>1.0m</option>
            </select>
          )}

          <button
            className={`icon-btn ${viewport.surfaceSnap ? 'primary' : ''}`}
            title="Surface Snap (project dragged object onto surface below)"
            onClick={() => setViewportPatch({ surfaceSnap: !viewport.surfaceSnap })}
          >
            <span>Surf</span>
          </button>
        </div>

        <div className="scene-toolbar-group">
          <select
            className="select-compact"
            value={viewport.shadingMode}
            onChange={(e) => setViewportPatch({ shadingMode: e.target.value as ShadingMode })}
            title="Shading Mode"
          >
            <option value="shaded">Shaded</option>
            <option value="wireframe">Wireframe</option>
            <option value="shaded-wireframe">Shaded Wire</option>
            <option value="albedo">Albedo</option>
            <option value="normals">Normals</option>
          </select>

          <button
            className={`icon-btn ${viewport.showGrid ? 'primary' : ''}`}
            title="Toggle Infinite Grid"
            onClick={() => setViewportPatch({ showGrid: !viewport.showGrid })}
          >
            <Grid3X3 size={12} />
          </button>

          <button
            className={`icon-btn ${viewport.showGizmos ? 'primary' : ''}`}
            title="Toggle 3D Gizmos (Cameras, Lights, Colliders)"
            onClick={() => setViewportPatch({ showGizmos: !viewport.showGizmos })}
          >
            <Eye size={12} />
            <span>Gizmos</span>
          </button>

          <button
            className="icon-btn"
            title="Focus Selected (F)"
            onClick={requestFocusSelected}
          >
            <Maximize size={12} />
          </button>
        </div>
      </div>

      {/* 3D Canvas Container */}
      <div
        className={`scene-canvas-host ${assetDragOver ? 'asset-drop-active' : ''}`}
        ref={containerRef}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('text/lunity-asset')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setAssetDragOver(true);
          }
        }}
        onDragLeave={() => setAssetDragOver(false)}
        onDrop={(e) => {
          setAssetDragOver(false);
          const raw = e.dataTransfer.getData('text/lunity-asset');
          if (!raw) return;
          e.preventDefault();
          const st = engineRef.current;
          const canvas = canvasRef.current;
          if (!st || !canvas) return;
          const payload = JSON.parse(raw) as { relPath: string; kind: string };

          const rect = canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          const ray = new THREE.Raycaster();
          ray.setFromCamera(ndc, st.activeCam);
          const hits = ray.intersectObjects(st.contentGroup.children, true);

          if (payload.kind === 'lushader') {
            for (const h of hits) {
              let cur: THREE.Object3D | null = h.object;
              while (cur) {
                if (typeof cur.userData.lunityNodeId === 'string') {
                  void applyShaderAssetToNode(payload.relPath, cur.userData.lunityNodeId);
                  return;
                }
                cur = cur.parent;
              }
            }
            return;
          }

          let spawnPos: [number, number, number] = [0, 0.75, 0];
          if (hits.length > 0) {
            const pt = hits[0].point;
            spawnPos = roundVec3([pt.x, pt.y + 0.5, pt.z]);
          } else {
            const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
            const pt = new THREE.Vector3();
            if (ray.ray.intersectPlane(groundPlane, pt)) {
              spawnPos = roundVec3([pt.x, 0.75, pt.z]);
            }
          }
          void instantiateAssetInScene(payload.relPath, spawnPos);
        }}
      >
        <canvas ref={canvasRef} className="scene-canvas" />

        {/* Interactive Orientation Gizmo HUD */}
        <div className="orientation-gizmo-hud">
          <svg width="84" height="84" viewBox="-42 -42 84 84">
            {orientationButtons.map((axis) => {
              const px = axis.vec[0] * 28;
              const py = -axis.vec[1] * 28;
              const isPositive = !axis.label.startsWith('-');
              return (
                <g
                  key={axis.preset}
                  style={{ cursor: 'pointer' }}
                  onClick={() => requestOrientationPreset(axis.preset)}
                >
                  {isPositive && (
                    <line
                      x1="0"
                      y1="0"
                      x2={px}
                      y2={py}
                      stroke={axis.color}
                      strokeWidth="2"
                      strokeOpacity="0.85"
                    />
                  )}
                  <circle
                    cx={px}
                    cy={py}
                    r={isPositive ? 9 : 5.5}
                    fill={axis.color}
                    fillOpacity={isPositive ? 0.92 : 0.55}
                    stroke="#0d1016"
                    strokeWidth="1"
                  />
                  {isPositive && (
                    <text
                      x={px}
                      y={py + 3.5}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#ffffff"
                      style={{ pointerEvents: 'none' }}
                    >
                      {axis.label}
                    </text>
                  )}
                </g>
              );
            })}
            <circle
              cx="0"
              cy="0"
              r="5"
              fill="#cbd5e1"
              style={{ cursor: 'pointer' }}
              onClick={() => requestOrientationPreset('iso')}
            >
              <title>Reset Isometric View</title>
            </circle>
          </svg>
          <button
            className="orientation-proj-btn"
            onClick={() =>
              setViewportPatch({
                projection: viewport.projection === 'perspective' ? 'orthographic' : 'perspective',
              })
            }
            title="Switch Perspective / Orthographic (5)"
          >
            {viewport.projection === 'perspective' ? 'Persp' : 'Iso'}
          </button>
        </div>

        {/* Selected Camera Mini-Preview HUD */}
        {(() => {
          const selCam = sceneDoc.nodes.find(
            (n) => n.id === selectedNodeIds[0] && (n.camera || n.components.some((c) => c.type === 'CameraComponent'))
          );
          if (!selCam) return null;
          const camCmp = selCam.components.find((c) => c.type === 'CameraComponent');
          const fov = Number(camCmp?.props.fov ?? selCam.camera?.fov ?? 60);
          const near = Number(camCmp?.props.near ?? selCam.camera?.near ?? 0.1);
          const far = Number(camCmp?.props.far ?? selCam.camera?.far ?? 1000);
          return (
            <div className="camera-pip-hud">
              <div style={{ fontWeight: 700, fontSize: 11, color: '#8cb8ff', marginBottom: 4 }}>
                Camera Preview · {selCam.name}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                FOV: {fov}° · Clip: {near}–{far}m
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                Pos: [{selCam.transform.position.map((v) => v.toFixed(1)).join(', ')}]
              </div>
            </div>
          );
        })()}

        {/* Bottom Viewport Hints */}
        <div className="viewport-hud-footer">
          {flyActive ? (
            <span className="chip accent">
              <Crosshair size={11} />
              FLY MODE · WASD/QE · Speed {viewport.flySpeed} m/s (Scroll)
            </span>
          ) : viewport.vertexSnapActive ? (
            <span className="chip accent">VERTEX SNAP ACTIVE (V)</span>
          ) : (
            <span className="viewport-hint-text">
              RMB+WASD/QE Fly · Alt+LMB Orbit · Alt+RMB Zoom · MMB Pan · Q/W/E/R Tools · F Focus
            </span>
          )}
        </div>
      </div>

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  );
};
