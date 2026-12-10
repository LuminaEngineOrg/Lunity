import { ALL_DOCK_PANELS } from './dockLayout';
import { isTauriRuntime } from './projectFs';
import { compileUserScript, type CompiledScriptRecord } from './scriptRuntime';
import type { DockPanelId } from './types';

const CHANNEL_NAME = 'lunity-editor-sync-v1';

const PANEL_DEFAULT_SIZES: Record<DockPanelId, { width: number; height: number }> = {
  scene: { width: 920, height: 620 },
  game: { width: 920, height: 600 },
  hierarchy: { width: 380, height: 640 },
  inspector: { width: 420, height: 700 },
  project: { width: 780, height: 420 },
  console: { width: 760, height: 380 },
  scripts: { width: 860, height: 620 },
};

const SYNCED_STORE_KEYS = [
  'settings',
  'activeProject',
  'projectEntries',
  'activeScenePath',
  'scene',
  'sceneDirty',
  'selectedNodeIds',
  'customTags',
  'viewport',
  'playState',
  'timeScale',
  'playStepToken',
  'gameView',
  'consolePrefs',
  'logs',
  'activeScriptPath',
  'scriptDrafts',
  'physicsSettings',
  'lightingState',
  'inputMap',
  'animationClip',
  'animatorMachine',
  'audioMixer',
  'vfxSystem',
  'terrainDoc',
  'gameUiCanvas',
  'navMeshDoc',
  'visualScript',
  'buildConfig',
  'detachedPanels',
] as const;

type SyncedKey = (typeof SYNCED_STORE_KEYS)[number];

const browserPopups = new Map<DockPanelId, Window>();
const windowInstanceId = `win-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

let activeChannel: BroadcastChannel | null = null;
let applyingRemote = false;

export function getDetachedPanelParam(): DockPanelId | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('detachedPanel') as DockPanelId | null;
  if (raw && ALL_DOCK_PANELS.includes(raw)) {
    return raw;
  }
  return null;
}

export function getDefaultPanelWindowSize(panelId: DockPanelId): { width: number; height: number } {
  return PANEL_DEFAULT_SIZES[panelId] ?? { width: 720, height: 520 };
}

export async function openDetachedWindow(
  panelId: DockPanelId,
  opts: {
    title: string;
    screenX?: number;
    screenY?: number;
    width?: number;
    height?: number;
  }
): Promise<'tauri' | 'popup' | 'floating'> {
  const defSize = getDefaultPanelWindowSize(panelId);
  const width = Math.round(opts.width ?? defSize.width);
  const height = Math.round(opts.height ?? defSize.height);
  const x = typeof opts.screenX === 'number' ? Math.max(0, Math.round(opts.screenX - width * 0.4)) : undefined;
  const y = typeof opts.screenY === 'number' ? Math.max(0, Math.round(opts.screenY - 24)) : undefined;

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_detached_panel_window', {
        panelId,
        title: opts.title,
        x,
        y,
        width,
        height,
      });
      return 'tauri';
    } catch {
      return 'floating';
    }
  }

  if (typeof window === 'undefined') {
    return 'floating';
  }

  // Reuse existing browser popup if still open
  const existing = browserPopups.get(panelId);
  if (existing && !existing.closed) {
    existing.focus();
    return 'popup';
  }

  const url = new URL(window.location.href);
  url.searchParams.set('detachedPanel', panelId);

  const left = x ?? Math.round((window.screenX || 80) + 120);
  const top = y ?? Math.round((window.screenY || 60) + 80);
  const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes`;

  try {
    const popup = window.open(url.toString(), `lunity-panel-${panelId}`, features);
    if (popup && !popup.closed) {
      browserPopups.set(panelId, popup);
      return 'popup';
    }
  } catch {
    // Popup blocked -> fall through to in-app floating window
  }
  return 'floating';
}

export async function closeDetachedWindow(panelId: DockPanelId): Promise<void> {
  const popup = browserPopups.get(panelId);
  if (popup) {
    browserPopups.delete(panelId);
    try {
      if (!popup.closed) popup.close();
    } catch {
      // Ignore popup close error
    }
  }
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('close_detached_panel_window', { panelId });
    } catch {
      // Ignore Tauri close error
    }
  }
}

export async function focusDetachedWindow(panelId: DockPanelId, title: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_detached_panel_window', { panelId, title });
      return true;
    } catch {
      return false;
    }
  }
  const popup = browserPopups.get(panelId);
  if (popup && !popup.closed) {
    popup.focus();
    return true;
  }
  return false;
}

export async function focusMainWindow(): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('focus_main_window');
    } catch {
      // Ignore
    }
  } else if (typeof window !== 'undefined' && window.opener && !window.opener.closed) {
    try {
      window.opener.focus();
    } catch {
      // Ignore
    }
  }
}

export function broadcastRedockPanel(panelId: DockPanelId): void {
  try {
    if (activeChannel) {
      activeChannel.postMessage({
        type: 'REDOCK_PANEL',
        panelId,
        sourceId: windowInstanceId,
      });
    } else if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: 'REDOCK_PANEL', panelId, sourceId: windowInstanceId });
      ch.close();
    }
  } catch {
    // Ignore broadcast error
  }
}

function extractSyncedSnapshot(state: Record<string, unknown>): Record<string, unknown> {
  const snap: Record<string, unknown> = {};
  for (const key of SYNCED_STORE_KEYS) {
    if (key in state) {
      snap[key] = state[key];
    }
  }
  return snap;
}

function recompileDrafts(drafts: Record<string, string>): Record<string, CompiledScriptRecord> {
  const compiled: Record<string, CompiledScriptRecord> = {};
  for (const [relPath, src] of Object.entries(drafts)) {
    const rec = compileUserScript(src, relPath);
    compiled[rec.className] = rec;
  }
  return compiled;
}

export interface SyncStoreLike {
  getState: () => Record<string, unknown> & {
    redockPanel?: (panel: DockPanelId) => void;
  };
  setState: (patch: Record<string, unknown>) => void;
  subscribe: (
    listener: (state: Record<string, unknown>, prevState: Record<string, unknown>) => void
  ) => () => void;
}

/**
 * Connect the current window's Zustand store to the cross-window BroadcastChannel + Tauri event bus.
 * Keeps Main Window and all Detached Panel OS Windows 100% live-synchronized.
 */
export function initWindowSync(
  store: SyncStoreLike,
  role: 'main' | 'detached',
  detachedPanelId?: DockPanelId
): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => {};
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);
  activeChannel = channel;

  const applyRemotePatch = (patch: Record<string, unknown>) => {
    if (!patch || typeof patch !== 'object') return;
    applyingRemote = true;
    try {
      const nextPatch: Record<string, unknown> = { ...patch };
      if (patch.scriptDrafts && typeof patch.scriptDrafts === 'object') {
        nextPatch.compiledScripts = recompileDrafts(patch.scriptDrafts as Record<string, string>);
      }
      store.setState(nextPatch);
    } finally {
      applyingRemote = false;
    }
  };

  channel.onmessage = (ev: MessageEvent) => {
    const msg = ev.data as {
      type?: string;
      sourceId?: string;
      state?: Record<string, unknown>;
      patch?: Record<string, unknown>;
      panelId?: DockPanelId;
    };
    if (!msg || msg.sourceId === windowInstanceId) return;

    if (msg.type === 'REQUEST_STATE' && role === 'main') {
      try {
        channel.postMessage({
          type: 'FULL_STATE',
          sourceId: windowInstanceId,
          state: extractSyncedSnapshot(store.getState()),
        });
      } catch {
        // Ignore non-cloneable edge cases
      }
      return;
    }

    if (msg.type === 'FULL_STATE' && role === 'detached' && msg.state) {
      applyRemotePatch(msg.state);
      return;
    }

    if (msg.type === 'STATE_PATCH' && msg.patch) {
      applyRemotePatch(msg.patch);
      return;
    }

    if (msg.type === 'REDOCK_PANEL' && role === 'main' && msg.panelId) {
      browserPopups.delete(msg.panelId);
      store.getState().redockPanel?.(msg.panelId);
    }
  };

  // Broadcast changed synced slices whenever local store mutates
  const unsubStore = store.subscribe((state, prevState) => {
    if (applyingRemote) return;
    const diff: Record<string, unknown> = {};
    let hasChanges = false;
    for (const key of SYNCED_STORE_KEYS as readonly SyncedKey[]) {
      if (state[key] !== prevState[key]) {
        diff[key] = state[key];
        hasChanges = true;
      }
    }
    if (!hasChanges) return;
    try {
      channel.postMessage({
        type: 'STATE_PATCH',
        sourceId: windowInstanceId,
        patch: diff,
      });
    } catch {
      // Ignore structuredClone errors if any
    }
  });

  // Listen for native Tauri detached window close events in main window
  let unlistenTauri: (() => void) | null = null;
  if (role === 'main' && isTauriRuntime()) {
    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<string>('lunity:panel-window-closed', (event) => {
          const panelId = event.payload as DockPanelId;
          if (ALL_DOCK_PANELS.includes(panelId)) {
            store.getState().redockPanel?.(panelId);
          }
        })
      )
      .then((unlisten) => {
        unlistenTauri = unlisten;
      })
      .catch(() => {});
  }

  // Request full state immediately when a detached window opens
  if (role === 'detached') {
    channel.postMessage({ type: 'REQUEST_STATE', sourceId: windowInstanceId });
  }

  const onBeforeUnload = () => {
    if (role === 'detached' && detachedPanelId) {
      broadcastRedockPanel(detachedPanelId);
    } else if (role === 'main') {
      for (const popup of browserPopups.values()) {
        try {
          if (!popup.closed) popup.close();
        } catch {
          // Ignore
        }
      }
      browserPopups.clear();
    }
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  return () => {
    window.removeEventListener('beforeunload', onBeforeUnload);
    unsubStore();
    unlistenTauri?.();
    if (activeChannel === channel) activeChannel = null;
    channel.close();
  };
}
