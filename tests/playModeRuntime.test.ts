import { describe, expect, it } from 'vitest';
import { mountLuminaRuntime } from '../src/core/playModeRuntime';
import { buildTemplateScene } from '../src/core/projectFs';

describe('PlayModeRuntime (Headless LuminaEngine)', () => {
  it('mounts a LunitySceneDocument into real LuminaEngine and simulates gravity via fixedUpdate', () => {
    const doc = buildTemplateScene('physics-sandbox', 'PlayTest');
    const session = mountLuminaRuntime(doc, null, { headless: true });

    const chassis = session.nodeMap.get('node-chassis');
    expect(chassis).toBeDefined();
    const initialY = chassis!.transform.position.y;

    for (let i = 0; i < 30; i++) {
      session.stepFixed(1 / 60);
    }

    // Gravity pulls the RigidBody vehicle chassis downward during simulation
    expect(chassis!.transform.position.y).toBeLessThan(initialY);
    const stats = session.getStats(60, 16.6);
    expect(stats.physicsBodies).toBeGreaterThanOrEqual(1);
    expect(stats.simTime).toBeCloseTo(0.5, 1);

    session.dispose();
  });

  it('wires Canvas UI HUD and native cursor capture/release lifecycle across play states', () => {
    const doc = buildTemplateScene('physics-sandbox', 'CursorUiTest');
    const ops: string[] = [];
    const session = mountLuminaRuntime(doc, null, {
      headless: true,
      nativeCursorBridge: {
        isAvailable: () => true,
        capture: () => {
          ops.push('capture');
          return true;
        },
        release: () => {
          ops.push('release');
        },
        warp: () => {
          ops.push('warp');
        },
      },
    });

    session.setPlayState('playing');
    expect(session.runtimeContext.getCursorMode()).toBe('ui');

    session.runtimeContext.captureCursor();
    expect(session.runtimeContext.isCursorCaptured()).toBe(true);
    expect(session.runtimeContext.getCursorMode()).toBe('locked');
    expect(session.runtimeContext.ui.cursor.visible).toBe(false);
    expect(ops).toContain('capture');

    session.runtimeContext.releaseCursor({ showGameCursor: true });
    expect(session.runtimeContext.isCursorCaptured()).toBe(false);
    expect(session.runtimeContext.getCursorMode()).toBe('ui');
    expect(session.runtimeContext.ui.cursor.visible).toBe(true);
    expect(ops).toContain('release');

    session.runtimeContext.setHud({ active: true, hp: 75, score: 300 });
    expect(session.runtimeContext.ui.hudState?.hp).toBe(75);

    session.setPlayState('edit');
    expect(session.runtimeContext.getCursorMode()).toBe('system');
    expect(session.runtimeContext.ui.hudState).toBeNull();
    expect(session.runtimeContext.ui.cursor.visible).toBe(false);

    session.dispose();
  });
});
