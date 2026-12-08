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
});
