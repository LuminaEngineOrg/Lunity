import { parseLuBenchAssetToNodes, parseLuShaderJson } from './luBenchBridge';
import type { LunitySceneDocument, SceneNodeData } from './types';

export type LiveLinkStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface LiveLinkPayload {
  type:
    | 'asset:update'
    | 'material:update'
    | 'shader:update'
    | 'prefab:update'
    | 'environment:update'
    | 'scene:sync'
    | string;
  assetId?: string;
  nodeName?: string;
  sourcePath?: string;
  timestamp?: number;
  data?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface LiveLinkHistoryEntry {
  id: string;
  timestamp: number;
  type: string;
  target: string;
  summary: string;
  rawPayload: LiveLinkPayload;
  previousSceneSnapshot: LunitySceneDocument;
}

export interface LiveLinkApplyResult {
  scene: LunitySceneDocument;
  changedCount: number;
  target: string;
  summary: string;
}

function matchesTargetNode(node: SceneNodeData, payload: LiveLinkPayload): boolean {
  const assetId = payload.assetId ?? (payload.data?.assetId as string | undefined);
  const nodeName = payload.nodeName ?? (payload.data?.name as string | undefined);
  const sourcePath = payload.sourcePath ?? (payload.data?.sourcePath as string | undefined);

  if (assetId && node.luAsset?.assetId === assetId) return true;
  if (sourcePath && node.luAsset?.sourcePath === sourcePath) return true;
  if (nodeName && node.name === nodeName) return true;
  return false;
}

/**
 * Pure patcher applying an incoming LuBench Live Link WebSocket payload onto LunitySceneDocument.
 */
export function applyLiveLinkPayloadToScene(
  scene: LunitySceneDocument,
  payload: LiveLinkPayload
): LiveLinkApplyResult {
  const body = (payload.data ?? payload.payload ?? payload) as Record<string, unknown>;
  const type = String(payload.type || 'unknown');

  if (type === 'environment:update') {
    const presetRaw = String(body.preset ?? scene.environment.preset);
    const presetMap: Record<string, LunitySceneDocument['environment']['preset']> = {
      studio_softbox: 'studio',
      studio: 'studio',
      sunset_golden: 'sunset',
      sunset: 'sunset',
      night_moon: 'night',
      night: 'night',
      warehouse: 'overcast',
      overcast: 'overcast',
      daylight_sky: 'dawn',
      dawn: 'dawn',
    };
    const nextPreset = presetMap[presetRaw] ?? scene.environment.preset;
    return {
      scene: {
        ...scene,
        environment: {
          ...scene.environment,
          preset: nextPreset,
          ambientColor:
            typeof body.ambientColor === 'string'
              ? body.ambientColor
              : scene.environment.ambientColor,
          ambientIntensity:
            typeof body.ambientIntensity === 'number'
              ? body.ambientIntensity
              : scene.environment.ambientIntensity,
        },
      },
      changedCount: 1,
      target: 'Environment',
      summary: `Synced environment preset → "${nextPreset}"`,
    };
  }

  if (type === 'material:update') {
    let changed = 0;
    const nextNodes = scene.nodes.map((node) => {
      if (!matchesTargetNode(node, payload) && !(payload.assetId === '*' && node.material)) {
        return node;
      }
      changed += 1;
      const prev = node.material ?? {
        color: '#ffffff',
        roughness: 0.5,
        metalness: 0,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      };
      return {
        ...node,
        material: {
          ...prev,
          color: typeof body.color === 'string' ? body.color : prev.color,
          roughness: typeof body.roughness === 'number' ? body.roughness : prev.roughness,
          metalness: typeof body.metalness === 'number' ? body.metalness : prev.metalness,
          emissive: typeof body.emissive === 'string' ? body.emissive : prev.emissive,
          emissiveIntensity:
            typeof body.emissiveIntensity === 'number'
              ? body.emissiveIntensity
              : prev.emissiveIntensity,
        },
      };
    });
    const targetLabel = String(payload.assetId ?? payload.nodeName ?? 'Material');
    return {
      scene: { ...scene, nodes: nextNodes },
      changedCount: changed,
      target: targetLabel,
      summary: `Updated PBR material on ${changed} instance(s)`,
    };
  }

  if (type === 'shader:update') {
    const shader = parseLuShaderJson(
      JSON.stringify(body),
      String(payload.sourcePath ?? `LiveLink/${body.name ?? 'Shader'}.lushader.json`)
    );
    let changed = 0;
    const nextNodes = scene.nodes.map((node) => {
      const matched =
        matchesTargetNode(node, payload) ||
        (node.shader?.name && node.shader.name === shader.name) ||
        payload.assetId === '*';
      if (!matched) return node;
      changed += 1;
      return { ...node, shader };
    });
    return {
      scene: { ...scene, nodes: nextNodes },
      changedCount: changed,
      target: shader.name,
      summary: `Hot-reloaded GLSL shader "${shader.name}" on ${changed} instance(s)`,
    };
  }

  if (type === 'asset:update' || type === 'prefab:update' || type === 'scene:sync') {
    const sourcePath = String(
      payload.sourcePath ?? `Assets/LiveLink/${payload.assetId ?? 'LiveAsset'}.luasset.json`
    );
    const parsedNodes = parseLuBenchAssetToNodes(JSON.stringify(body), sourcePath);
    if (parsedNodes.length === 0) {
      return { scene, changedCount: 0, target: sourcePath, summary: 'Empty asset payload' };
    }

    const templateNode = parsedNodes[0];
    let matchedCount = 0;

    const updatedNodes = scene.nodes.map((node) => {
      if (!matchesTargetNode(node, payload)) return node;
      matchedCount += 1;
      return {
        ...node,
        primitive: templateNode.primitive,
        luAsset: templateNode.luAsset ?? node.luAsset,
        material: templateNode.material ?? node.material,
        shader: templateNode.shader ?? node.shader,
        components:
          templateNode.components.length > 0 ? templateNode.components : node.components,
      };
    });

    if (matchedCount > 0) {
      return {
        scene: { ...scene, nodes: updatedNodes },
        changedCount: matchedCount,
        target: templateNode.name,
        summary: `Hot-updated ${matchedCount} bound instance(s) of "${templateNode.name}"`,
      };
    }

    // If not yet in scene, spawn directly into the scene
    return {
      scene: { ...scene, nodes: [...scene.nodes, ...parsedNodes] },
      changedCount: parsedNodes.length,
      target: templateNode.name,
      summary: `Spawned live LuBench asset "${templateNode.name}" (${parsedNodes.length} node(s))`,
    };
  }

  return {
    scene,
    changedCount: 0,
    target: type,
    summary: `Ignored unsupported Live Link message "${type}"`,
  };
}

export class LunityLiveLinkConnection {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manualClose = false;
  private url = 'ws://127.0.0.1:47822';
  private autoReconnect = true;

  private readonly onStatus: (status: LiveLinkStatus, info?: string) => void;
  private readonly onPayload: (payload: LiveLinkPayload) => void;

  constructor(
    onStatus: (status: LiveLinkStatus, info?: string) => void,
    onPayload: (payload: LiveLinkPayload) => void
  ) {
    this.onStatus = onStatus;
    this.onPayload = onPayload;
  }

  connect(url: string, autoReconnect = true): void {
    this.disconnect();
    this.url = url;
    this.autoReconnect = autoReconnect;
    this.manualClose = false;

    if (typeof WebSocket === 'undefined') {
      this.onStatus('error', 'WebSocket API unavailable');
      return;
    }

    this.onStatus('connecting');
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.onStatus('connected', `Connected to ${url}`);
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as LiveLinkPayload;
          this.onPayload(parsed);
        } catch {
          // Ignore non-JSON heartbeat frames
        }
      };

      ws.onerror = () => {
        this.onStatus('error', `Unable to reach LuBench Live Link at ${url}`);
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.manualClose) {
          this.onStatus('disconnected');
          return;
        }
        this.onStatus('disconnected', 'Waiting for LuBench Live Link server...');
        if (this.autoReconnect) {
          this.reconnectTimer = setTimeout(() => {
            if (!this.manualClose) {
              this.connect(this.url, this.autoReconnect);
            }
          }, 3000);
        }
      };
    } catch (err) {
      this.onStatus('error', String(err));
    }
  }

  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
    this.onStatus('disconnected');
  }
}

