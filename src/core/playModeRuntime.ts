import * as THREE from 'three';
import {
  BoxCollider,
  buildGeometryFromMeshData,
  CameraComponent,
  CapsuleCollider,
  Engine as LuminaEngine,
  GameObject,
  InputManager,
  RigidBody,
  SphereCollider,
  UICanvas,
  type CursorMode,
  type NativeCursorBridge,
} from '@lumina-engine/core';
import { createNativeCursorBridge, releaseAllNativeCursors } from './nativeCursor';
import type { CompiledScriptRecord } from './scriptRuntime';
import type { LunitySceneDocument, SceneNodeData } from './types';
import type { GameUiCanvasDoc } from './uiCanvasSystem';
import { DEG2RAD } from './viewportMath';

export type PlayState = 'edit' | 'playing' | 'paused';

export type AspectPresetId =
  | 'free'
  | '16:9'
  | '16:10'
  | '21:9'
  | '1080p'
  | 'mobile-portrait'
  | 'mobile-landscape';

export interface GameStatsSnapshot {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  physicsBodies: number;
  simTime: number;
}

export interface RuntimeHudState {
  active?: boolean;
  hp?: number;
  maxHp?: number;
  ammo?: number;
  magSize?: number;
  reloading?: boolean;
  weaponName?: string;
  wave?: number;
  kills?: number;
  score?: number;
  showCrosshair?: boolean;
  hitmarker?: 'none' | 'body' | 'head';
  damageFlash?: number;
  toast?: string;
  gameOver?: boolean;
  hint?: string;
}

export interface LunityRuntimeContext {
  engine: LuminaEngine;
  ui: UICanvas;
  input: InputManager;
  scene: THREE.Scene | null;
  canvas: HTMLCanvasElement | null;
  camera: THREE.Camera | null;
  nodeMap: Map<string, GameObject>;
  nodeByName: Map<string, GameObject>;
  isPlaying: () => boolean;
  setHud: (patch: Partial<RuntimeHudState> | null) => void;
  captureCursor: () => void;
  releaseCursor: (opts?: { showGameCursor?: boolean }) => void;
  setCursorMode: (mode: CursorMode) => void;
  getCursorMode: () => CursorMode;
  isCursorCaptured: () => boolean;
  log: (level: 'info' | 'warn' | 'error', msg: string) => void;
  shared: Record<string, unknown>;
}

function buildPrimitiveGeometry(primitive: SceneNodeData['primitive']): THREE.BufferGeometry {
  switch (primitive) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 24, 16);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.35, 0.9, 8, 16);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 20);
    case 'plane':
      return new THREE.PlaneGeometry(1, 1);
    case 'torus':
      return new THREE.TorusGeometry(0.45, 0.16, 12, 24);
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export interface MountedRuntimeSession {
  engine: LuminaEngine;
  nodeMap: Map<string, GameObject>;
  animatedShaders: THREE.ShaderMaterial[];
  runtimeContext: LunityRuntimeContext;
  setPlayState: (state: PlayState) => void;
  setUiCanvasDoc: (doc: GameUiCanvasDoc | null) => void;
  stepFixed: (fixedDt?: number) => void;
  syncCamera: () => void;
  getStats: (fps: number, frameTimeMs: number) => GameStatsSnapshot;
  dispose: () => void;
}

/**
 * Mount a LunitySceneDocument into a real isolated @lumina-engine/core Engine instance.
 * Supports both visual WebGL canvas rendering (with integrated Canvas UI & native cursor capture)
 * and headless physics execution (unit tests).
 */
export function mountLuminaRuntime(
  sceneDoc: LunitySceneDocument,
  canvas: HTMLCanvasElement | null,
  options: {
    width?: number;
    height?: number;
    headless?: boolean;
    gravity?: [number, number, number];
    scriptRegistry?: Record<string, CompiledScriptRecord>;
    uiCanvasDoc?: GameUiCanvasDoc | null;
    nativeCursorBridge?: NativeCursorBridge | null;
    isPlaying?: () => boolean;
    onHudUpdate?: (patch: Partial<RuntimeHudState>) => void;
    onUiEvent?: (signal: string, payload: unknown) => void;
    onHudAction?: (action: string) => void;
    onCursorModeChange?: (mode: CursorMode, captured: boolean) => void;
    onLog?: (level: 'info' | 'warn' | 'error', msg: string) => void;
  } = {}
): MountedRuntimeSession {
  const headless = options.headless ?? !canvas;
  const gravity = options.gravity ?? [0, -9.81, 0];
  const cursorBridge = options.nativeCursorBridge !== undefined
    ? options.nativeCursorBridge
    : (headless ? null : createNativeCursorBridge());

  const initialPlaying = options.isPlaying ? options.isPlaying() : true;

  const engine = new LuminaEngine(headless ? null : canvas, {
    headless,
    input: {
      enablePointerLock: false,
      autoHideSystemCursor: true,
      active: !headless && initialPlaying,
      initialCursorMode: !headless && initialPlaying ? 'ui' : 'system',
      nativeCursorBridge: cursorBridge,
      onCursorModeChange: (mode, locked) => options.onCursorModeChange?.(mode, locked),
    },
    ui: {
      width: options.width ?? 800,
      height: options.height ?? 450,
      enableWebGLComposite: !headless,
      onHudAction: (action) => options.onHudAction?.(action),
    },
    renderer: headless
      ? undefined
      : {
          width: options.width ?? 800,
          height: options.height ?? 450,
          autoResize: false,
          antialias: true,
          shadows: true,
          toneMapping: THREE.ACESFilmicToneMapping,
        },
    physics: {
      gravity: gravity[1],
    },
    defaultSceneName: sceneDoc.name,
  });

  if (options.uiCanvasDoc) {
    engine.ui.loadDocument(options.uiCanvasDoc);
  }

  const unsubUiClick = engine.events.on('ui:click', (payload: { signal?: string }) => {
    const signal = payload?.signal || 'ui:onClick';
    options.onUiEvent?.(signal, payload);
  });
  const unsubUiChange = engine.events.on('ui:change', (payload: { widget?: { eventBinding?: string } }) => {
    const signal = payload?.widget?.eventBinding || 'ui:change';
    options.onUiEvent?.(signal, payload);
  });

  const activeScene = engine.activeScene;
  if (activeScene) {
    activeScene.setBackground(sceneDoc.environment.fogColor || '#141923');
    if (sceneDoc.environment.fogEnabled) {
      activeScene.setFog(
        new THREE.Fog(
          sceneDoc.environment.fogColor,
          sceneDoc.environment.fogNear,
          sceneDoc.environment.fogFar
        )
      );
    }
    const hemi = new THREE.HemisphereLight(
      sceneDoc.environment.ambientColor || '#b8cced',
      '#1e2432',
      sceneDoc.environment.ambientIntensity ?? 0.55
    );
    activeScene.addLight(hemi);
  }

  const nodeMap = new Map<string, GameObject>();
  const nodeByName = new Map<string, GameObject>();
  const animatedShaders: THREE.ShaderMaterial[] = [];
  const pendingScripts: Array<{
    go: GameObject;
    node: SceneNodeData;
    type: string;
    props: Record<string, unknown>;
  }> = [];

  // Pass 1: Create GameObjects, meshes, lights, physics & built-in components
  for (const node of sceneDoc.nodes) {
    if (!node.active) continue;

    let meshOrGroup: THREE.Object3D = new THREE.Group();
    const hasCustomMesh = Boolean(node.luAsset?.meshData?.positions?.length);

    if (node.primitive || hasCustomMesh) {
      const geo = hasCustomMesh
        ? buildGeometryFromMeshData(node.luAsset!.meshData!)
        : buildPrimitiveGeometry(node.primitive);

      let mat: THREE.Material;
      if (node.shader) {
        const uniforms: Record<string, THREE.IUniform> = { uTime: { value: 0 } };
        for (const [k, raw] of Object.entries(node.shader.uniforms ?? {})) {
          if (typeof raw === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw)) {
            uniforms[k] = { value: new THREE.Color(raw) };
          } else {
            uniforms[k] = { value: raw };
          }
        }
        const sm = new THREE.ShaderMaterial({
          vertexShader: node.shader.vertexShader,
          fragmentShader: node.shader.fragmentShader,
          uniforms,
        });
        animatedShaders.push(sm);
        mat = sm;
      } else {
        const m = node.material ?? {
          color: '#cbd5e1',
          roughness: 0.5,
          metalness: 0.1,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        };
        mat = new THREE.MeshStandardMaterial({
          color: m.color,
          roughness: m.roughness,
          metalness: m.metalness,
          emissive: m.emissive,
          emissiveIntensity: m.emissiveIntensity,
          wireframe: m.wireframe,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.lunityNodeId = node.id;
      mesh.userData.lunityTag = node.tag;
      mesh.userData.lunityName = node.name;
      meshOrGroup = mesh;
    }

    const go = new GameObject(node.name, node.tag);
    go.transform.name = node.name;
    go.transform.userData.lunityNodeId = node.id;
    go.transform.userData.lunityTag = node.tag;
    go.transform.userData.gameObject = go;
    go.transform.position.set(...node.transform.position);
    go.transform.rotation.set(
      node.transform.rotation[0] * DEG2RAD,
      node.transform.rotation[1] * DEG2RAD,
      node.transform.rotation[2] * DEG2RAD
    );
    go.transform.scale.set(...node.transform.scale);
    go.transform.visible = node.visible;
    if (meshOrGroup instanceof THREE.Mesh) {
      meshOrGroup.userData.gameObject = go;
      go.transform.add(meshOrGroup);
    }

    if (node.light && activeScene) {
      let light: THREE.Light;
      if (node.light.kind === 'point') {
        light = new THREE.PointLight(node.light.color, node.light.intensity, node.light.range ?? 30);
      } else if (node.light.kind === 'spot') {
        light = new THREE.SpotLight(node.light.color, node.light.intensity, node.light.range ?? 40);
      } else if (node.light.kind === 'hemisphere') {
        light = new THREE.HemisphereLight(node.light.color, '#222836', node.light.intensity);
      } else {
        const dir = new THREE.DirectionalLight(node.light.color, node.light.intensity);
        dir.castShadow = node.light.castShadow;
        light = dir;
      }
      if (node.parentId) {
        go.transform.add(light);
      } else {
        light.position.set(...node.transform.position);
        activeScene.addLight(light);
      }
    }

    // Attach built-in LuminaEngine components (colliders before RigidBody so RigidBody binds them)
    const sortedComponents = [...node.components].sort((a, b) =>
      a.type === 'RigidBody' ? 1 : b.type === 'RigidBody' ? -1 : 0
    );

    for (const cmp of sortedComponents) {
      if (!cmp.enabled) continue;
      if (cmp.type === 'BoxCollider') {
        const sizeArr = Array.isArray(cmp.props.size)
          ? (cmp.props.size as number[])
          : node.transform.scale;
        go.addComponent(
          BoxCollider,
          new THREE.Vector3(
            Number(sizeArr[0]) || 1,
            Number(sizeArr[1]) || 1,
            Number(sizeArr[2]) || 1
          ),
          new THREE.Vector3(0, 0, 0),
          { isTrigger: Boolean(cmp.props.isTrigger) }
        );
      } else if (cmp.type === 'SphereCollider') {
        go.addComponent(
          SphereCollider,
          Number(cmp.props.radius ?? 0.5),
          new THREE.Vector3(0, 0, 0),
          { isTrigger: Boolean(cmp.props.isTrigger) }
        );
      } else if (cmp.type === 'CapsuleCollider') {
        go.addComponent(
          CapsuleCollider,
          Number(cmp.props.radius ?? 0.4),
          Number(cmp.props.height ?? 1.8),
          new THREE.Vector3(0, 0, 0),
          {
            isTrigger: Boolean(cmp.props.isTrigger),
            stepHeight: Number(cmp.props.stepHeight ?? 0.35),
          }
        );
      } else if (cmp.type === 'RigidBody') {
        go.addComponent(RigidBody, {
          bodyType: Boolean(cmp.props.isKinematic) ? 'kinematic' : 'dynamic',
          mass: Number(cmp.props.mass ?? 1),
          useGravity: cmp.props.useGravity !== false,
          linearDamping: Number(cmp.props.linearDrag ?? 0.05),
          restitution: Number(cmp.props.restitution ?? 0.2),
        });
      } else if (cmp.type === 'CameraComponent') {
        go.addComponent(CameraComponent, {
          fov: Number(cmp.props.fov ?? node.camera?.fov ?? 60),
          near: Number(cmp.props.near ?? node.camera?.near ?? 0.05),
          far: Number(cmp.props.far ?? node.camera?.far ?? 1000),
          active: Boolean(cmp.props.isMain ?? node.camera?.isMain),
        });
      } else if (options.scriptRegistry && options.scriptRegistry[cmp.type]?.ComponentClass) {
        pendingScripts.push({ go, node, type: cmp.type, props: cmp.props ?? {} });
      }
    }

    // Static collider without RigidBody -> register static RigidBody so dynamic objects collide with it
    const hasCollider = sortedComponents.some(
      (c) =>
        c.enabled &&
        (c.type === 'BoxCollider' || c.type === 'SphereCollider' || c.type === 'CapsuleCollider')
    );
    const hasRb = sortedComponents.some((c) => c.enabled && c.type === 'RigidBody');
    if (hasCollider && !hasRb) {
      go.addComponent(RigidBody, { bodyType: 'static', mass: 0, useGravity: false });
    }

    engine.addGameObject(go);
    nodeMap.set(node.id, go);
    nodeByName.set(node.name, go);
  }

  // Pass 2: Wire true parent-child transform hierarchy in Three.js scene graph
  for (const node of sceneDoc.nodes) {
    if (!node.parentId) continue;
    const childGo = nodeMap.get(node.id);
    const parentGo = nodeMap.get(node.parentId);
    if (childGo && parentGo && childGo !== parentGo) {
      parentGo.transform.add(childGo.transform);
    }
  }

  // Locate Main Camera node & GameObject
  const mainCamNode =
    sceneDoc.nodes.find((n) => n.camera?.isMain) ?? sceneDoc.nodes.find((n) => n.camera);
  const mainCamGo = mainCamNode ? nodeMap.get(mainCamNode.id) ?? null : null;

  const camWorldPos = new THREE.Vector3();
  const camWorldQuat = new THREE.Quaternion();

  const syncCamera = () => {
    const cam = engine.renderer?.camera;
    if (!cam) return;
    if (mainCamGo) {
      mainCamGo.transform.updateWorldMatrix(true, false);
      const isChildOfMainCam = cam.parent === mainCamGo.transform;
      if (isChildOfMainCam) {
        cam.position.set(0, 0, 0);
        cam.quaternion.identity();
      } else {
        mainCamGo.transform.getWorldPosition(camWorldPos);
        mainCamGo.transform.getWorldQuaternion(camWorldQuat);
        cam.position.copy(camWorldPos);
        cam.quaternion.copy(camWorldQuat);
      }
      if (cam instanceof THREE.PerspectiveCamera) {
        const targetFov = mainCamNode?.camera?.fov ?? 60;
        const targetNear = Math.min(0.05, mainCamNode?.camera?.near ?? 0.05);
        const targetFar = mainCamNode?.camera?.far ?? 1000;
        if (cam.fov !== targetFov || cam.near !== targetNear || cam.far !== targetFar) {
          cam.fov = targetFov;
          cam.near = targetNear;
          cam.far = targetFar;
          cam.updateProjectionMatrix();
        }
      }
      cam.updateMatrixWorld(true);
    } else {
      cam.position.set(0, 4, 9);
      cam.lookAt(0, 0.5, 0);
    }
  };
  syncCamera();

  const runtimeContext: LunityRuntimeContext = {
    engine,
    ui: engine.ui,
    input: engine.inputManager,
    scene: activeScene?.threeScene ?? null,
    canvas,
    camera: engine.renderer?.camera ?? null,
    nodeMap,
    nodeByName,
    isPlaying: options.isPlaying ?? (() => true),
    setHud: (patch) => {
      engine.ui.setHudState(patch);
      if (patch) options.onHudUpdate?.(patch);
    },
    captureCursor: () => {
      if (!runtimeContext.isPlaying()) return;
      engine.inputManager.captureCursor();
    },
    releaseCursor: (opts) => {
      engine.inputManager.releaseCursor(opts);
    },
    setCursorMode: (mode) => {
      engine.inputManager.setCursorMode(mode);
    },
    getCursorMode: () => engine.inputManager.getCursorMode(),
    isCursorCaptured: () => engine.inputManager.isPointerLocked(),
    log: (level, msg) => options.onLog?.(level, msg),
    shared: {},
  };

  // Pass 3: Instantiate & start user Component scripts after full hierarchy exists
  const startedInstances: Array<{ onDestroy?: () => void }> = [];
  for (const item of pendingScripts) {
    const scriptRec = options.scriptRegistry?.[item.type];
    if (!scriptRec?.ComponentClass) continue;
    const inst = item.go.addComponent(scriptRec.ComponentClass);
    const bag = inst as unknown as Record<string, unknown>;
    bag.runtime = runtimeContext;
    for (const [k, v] of Object.entries(item.props)) {
      bag[k] = v;
    }
    startedInstances.push(inst as unknown as { onDestroy?: () => void });
  }
  for (const inst of startedInstances) {
    const maybeStart = (inst as unknown as { onStart?: () => void }).onStart;
    if (typeof maybeStart === 'function') {
      try {
        maybeStart.call(inst);
      } catch (err) {
        options.onLog?.('error', `Script onStart error: ${String(err)}`);
      }
    }
  }

  const setPlayState = (state: PlayState) => {
    if (state === 'edit') {
      engine.ui.clearHudState();
      engine.inputManager.setActive(false);
      releaseAllNativeCursors();
    } else if (state === 'paused') {
      engine.inputManager.setActive(true);
      engine.inputManager.releaseCursor({ showGameCursor: true });
    } else {
      engine.inputManager.setActive(true);
      if (engine.inputManager.getCursorMode() === 'system') {
        engine.inputManager.setCursorMode('ui');
      }
    }
  };

  const setUiCanvasDoc = (doc: GameUiCanvasDoc | null) => {
    engine.ui.loadDocument(doc);
  };

  let simTime = 0;

  const stepFixed = (fixedDt = 1 / 60) => {
    simTime += fixedDt;
    engine.physicsEngine.update(fixedDt);
    for (const go of nodeMap.values()) {
      go.fixedUpdate?.(fixedDt);
      go.update?.(fixedDt);
      for (const comp of go.components) {
        const onUpd = (comp as unknown as { onUpdate?: (dt: number) => void }).onUpdate;
        if (typeof onUpd === 'function') {
          try {
            onUpd.call(comp, fixedDt);
          } catch (err) {
            options.onLog?.('error', `Script onUpdate error: ${String(err)}`);
          }
        }
      }
    }
    syncCamera();
    for (const sm of animatedShaders) {
      if (sm.uniforms.uTime) sm.uniforms.uTime.value = simTime;
    }
    engine.inputManager.lateUpdate();
  };

  const getStats = (fps: number, frameTimeMs: number): GameStatsSnapshot => {
    const info = engine.renderer?.renderer?.info;
    return {
      fps: Math.round(fps),
      frameTimeMs: Math.round(frameTimeMs * 100) / 100,
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      physicsBodies: engine.physicsEngine?.rigidBodies?.length ?? 0,
      simTime: Math.round(simTime * 100) / 100,
    };
  };

  const dispose = () => {
    unsubUiClick();
    unsubUiChange();
    for (const inst of startedInstances) {
      if (typeof inst.onDestroy === 'function') {
        try {
          inst.onDestroy();
        } catch {
          // Ignore script teardown error
        }
      }
    }
    try {
      engine.dispose();
    } catch {
      // Ignore cleanup errors
    }
  };

  return {
    engine,
    nodeMap,
    animatedShaders,
    runtimeContext,
    setPlayState,
    setUiCanvasDoc,
    stepFixed,
    syncCamera,
    getStats,
    dispose,
  };
}
