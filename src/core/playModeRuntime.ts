import * as THREE from 'three';
import {
  BoxCollider,
  buildGeometryFromMeshData,
  CameraComponent,
  CapsuleCollider,
  Engine as LuminaEngine,
  GameObject,
  RigidBody,
  SphereCollider,
} from '@lumina-engine/core';
import type { CompiledScriptRecord } from './scriptRuntime';
import type { LunitySceneDocument, SceneNodeData } from './types';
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
  stepFixed: (fixedDt?: number) => void;
  getStats: (fps: number, frameTimeMs: number) => GameStatsSnapshot;
  dispose: () => void;
}

/**
 * Mount a LunitySceneDocument into a real isolated @lumina-engine/core Engine instance.
 * Supports both visual WebGL canvas rendering and headless physics execution (unit tests).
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
  } = {}
): MountedRuntimeSession {
  const headless = options.headless ?? !canvas;
  const gravity = options.gravity ?? [0, -9.81, 0];

  const engine = new LuminaEngine(headless ? null : canvas, {
    headless,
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
  const animatedShaders: THREE.ShaderMaterial[] = [];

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
      meshOrGroup = mesh;
    }

    const go = new GameObject(node.name, node.tag);
    go.transform.position.set(...node.transform.position);
    go.transform.rotation.set(
      node.transform.rotation[0] * DEG2RAD,
      node.transform.rotation[1] * DEG2RAD,
      node.transform.rotation[2] * DEG2RAD
    );
    go.transform.scale.set(...node.transform.scale);
    go.transform.visible = node.visible;
    if (meshOrGroup instanceof THREE.Mesh) {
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
      light.position.set(...node.transform.position);
      activeScene.addLight(light);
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
          near: Number(cmp.props.near ?? node.camera?.near ?? 0.1),
          far: Number(cmp.props.far ?? node.camera?.far ?? 1000),
          active: Boolean(cmp.props.isMain ?? node.camera?.isMain),
        });
      } else if (options.scriptRegistry && options.scriptRegistry[cmp.type]?.ComponentClass) {
        const scriptRec = options.scriptRegistry[cmp.type];
        const Cls = scriptRec.ComponentClass!;
        const inst = go.addComponent(Cls);
        // Hydrate serialized properties onto the live component instance
        for (const [k, v] of Object.entries(cmp.props ?? {})) {
          (inst as unknown as Record<string, unknown>)[k] = v;
        }
        const maybeStart = (inst as unknown as { onStart?: () => void }).onStart;
        if (typeof maybeStart === 'function') {
          maybeStart.call(inst);
        }
      }
    }

    // Static collider without RigidBody → register static RigidBody so dynamic objects collide with it!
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
  }

  // Position fallback renderer camera to match the Main Camera node
  const mainCamNode =
    sceneDoc.nodes.find((n) => n.camera?.isMain) ?? sceneDoc.nodes.find((n) => n.camera);
  if (engine.renderer?.camera) {
    if (mainCamNode) {
      engine.renderer.camera.position.set(...mainCamNode.transform.position);
      engine.renderer.camera.rotation.set(
        mainCamNode.transform.rotation[0] * DEG2RAD,
        mainCamNode.transform.rotation[1] * DEG2RAD,
        mainCamNode.transform.rotation[2] * DEG2RAD
      );
      if (engine.renderer.camera instanceof THREE.PerspectiveCamera) {
        engine.renderer.camera.fov = mainCamNode.camera?.fov ?? 60;
        engine.renderer.camera.updateProjectionMatrix();
      }
    } else {
      engine.renderer.camera.position.set(0, 4, 9);
      engine.renderer.camera.lookAt(0, 0.5, 0);
    }
  }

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
          onUpd.call(comp, fixedDt);
        }
      }
    }
    for (const sm of animatedShaders) {
      if (sm.uniforms.uTime) sm.uniforms.uTime.value = simTime;
    }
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
    try {
      engine.stop();
      engine.renderer?.dispose();
    } catch {
      // Ignore cleanup errors
    }
  };

  return {
    engine,
    nodeMap,
    animatedShaders,
    stepFixed,
    getStats,
    dispose,
  };
}
