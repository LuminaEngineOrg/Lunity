import type { NativeCursorBridge } from '@lumina-engine/core';
import { isTauriRuntime } from './projectFs';

type InvokeFn = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

let cachedInvoke: InvokeFn | null = null;

async function getInvoke(): Promise<InvokeFn | null> {
  if (!isTauriRuntime()) return null;
  if (cachedInvoke) return cachedInvoke;
  try {
    const mod = await import('@tauri-apps/api/core');
    cachedInvoke = mod.invoke as InvokeFn;
    return cachedInvoke;
  } catch {
    return null;
  }
}

/**
 * Native OS cursor bridge backed by Tauri WebviewWindow commands
 * (`set_cursor_grab`, `set_cursor_visible`, `set_cursor_position`).
 * Returns `isAvailable() === false` in plain browser/test environments so
 * LuminaEngine's InputManager cleanly uses Pointer Lock + Canvas cursor fallback.
 */
export function createNativeCursorBridge(): NativeCursorBridge {
  return {
    isAvailable: () => isTauriRuntime(),
    async capture({ hideCursor, centerX, centerY }) {
      const invoke = await getInvoke();
      if (!invoke) return false;
      try {
        const ok = await invoke<boolean>('native_cursor_capture', {
          hideCursor,
          centerX,
          centerY,
        });
        return Boolean(ok);
      } catch {
        return false;
      }
    },
    async release({ showCursor }) {
      const invoke = await getInvoke();
      if (!invoke) return;
      try {
        await invoke('native_cursor_release', { showCursor });
      } catch {
        // Ignore native release errors
      }
    },
    async warp(x, y) {
      const invoke = await getInvoke();
      if (!invoke) return;
      try {
        await invoke('native_cursor_warp', { x, y });
      } catch {
        // Ignore warp errors
      }
    },
    async setVisible(visible) {
      const invoke = await getInvoke();
      if (!invoke) return;
      try {
        await invoke('native_cursor_set_visible', { visible });
      } catch {
        // Ignore visibility errors
      }
    },
  };
}

/**
 * Emergency/global release helper (e.g. on Ctrl+Alt exit or Play Mode stop).
 * Releases both browser Pointer Lock and Tauri OS cursor grab/visibility.
 */
export function releaseAllNativeCursors(): void {
  if (typeof document !== 'undefined' && document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch {
      // Ignore pointer lock exit errors
    }
  }
  if (isTauriRuntime()) {
    void getInvoke().then((invoke) =>
      invoke?.('native_cursor_release', { showCursor: true }).catch(() => {})
    );
  }
}
