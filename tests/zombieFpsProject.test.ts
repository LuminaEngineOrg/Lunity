import { describe, expect, it } from 'vitest';
import { mountLuminaRuntime, type RuntimeHudState } from '../src/core/playModeRuntime';
import { compileUserScript } from '../src/core/scriptRuntime';
import {
  buildZombieFpsInitialFiles,
  buildZombieFpsScene,
  ZOMBIE_AI_SCRIPT,
  ZOMBIE_FPS_PLAYER_SCRIPT,
} from '../src/core/zombieFpsProject';

describe('Zombie FPS Editor Project (Lunity Playable Scene & Scripts)', () => {
  it('compiles ZombieFpsPlayer.ts and ZombieAI.ts cleanly with Inspector properties', () => {
    const playerRec = compileUserScript(ZOMBIE_FPS_PLAYER_SCRIPT, 'Scripts/ZombieFpsPlayer.ts');
    expect(playerRec.error).toBeNull();
    expect(playerRec.className).toBe('ZombieFpsPlayer');
    expect(playerRec.ComponentClass).toBeTypeOf('function');
    expect(playerRec.schema.fields.map((f) => f.key)).toEqual(
      expect.arrayContaining(['moveSpeed', 'magSize', 'pistolDamage', 'headshotMultiplier', 'playerMaxHp'])
    );

    const zombieRec = compileUserScript(ZOMBIE_AI_SCRIPT, 'Scripts/ZombieAI.ts');
    expect(zombieRec.error).toBeNull();
    expect(zombieRec.className).toBe('ZombieAI');
    expect(zombieRec.ComponentClass).toBeTypeOf('function');
    expect(zombieRec.schema.fields.map((f) => f.key)).toEqual(
      expect.arrayContaining(['moveSpeed', 'maxHp', 'attackDamage', 'scoreValue', 'respawnOnDeath'])
    );
  });

  it('mounts parent-child hierarchy (Pistol under Main Camera, Zombie limbs) and drives zombie approach & headshots', () => {
    const sceneDoc = buildZombieFpsScene('ZombieFPS_Test');
    const playerRec = compileUserScript(ZOMBIE_FPS_PLAYER_SCRIPT, 'Scripts/ZombieFpsPlayer.ts');
    const zombieRec = compileUserScript(ZOMBIE_AI_SCRIPT, 'Scripts/ZombieAI.ts');

    let latestHud: RuntimeHudState = {};
    const session = mountLuminaRuntime(sceneDoc, null, {
      headless: true,
      scriptRegistry: {
        ZombieFpsPlayer: playerRec,
        ZombieAI: zombieRec,
      },
      onHudUpdate: (patch) => {
        latestHud = { ...latestHud, ...patch };
      },
    });

    const camGo = session.runtimeContext.nodeByName.get('Main Camera');
    const pistolRig = session.runtimeContext.nodeByName.get('Pistol_Rig');
    const zombie1 = session.runtimeContext.nodeByName.get('Zombie_Walker_1');

    expect(camGo).toBeDefined();
    expect(pistolRig).toBeDefined();
    expect(zombie1).toBeDefined();

    // Verify true parent-child hierarchy in Three.js scene graph & NO double-transform on active CameraComponent
    expect(pistolRig!.transform.parent).toBe(camGo!.transform);
    const camComp = camGo!.components.find(
      (c) => (c as unknown as { threeCamera?: { position: { length: () => number } } }).threeCamera
    ) as unknown as { threeCamera: { position: { x: number; y: number; z: number } } };
    expect(camComp).toBeDefined();
    expect(camComp.threeCamera.position.x).toBeCloseTo(0, 5);
    expect(camComp.threeCamera.position.y).toBeCloseTo(0, 5);
    expect(camComp.threeCamera.position.z).toBeCloseTo(0, 5);

    // Zombies move closer to Main Camera over 1 second of Play Mode
    const startDist = zombie1!.transform.position.distanceTo(camGo!.transform.position);
    for (let i = 0; i < 60; i++) {
      session.stepFixed(1 / 60);
    }
    const endDist = zombie1!.transform.position.distanceTo(camGo!.transform.position);
    expect(endDist).toBeLessThan(startDist - 1.5);

    // Simulate headshot kill on Zombie_Walker_1 and confirm HUD score/kills update
    const zComp = zombie1!.components.find(
      (c) => typeof (c as unknown as { takeDamage?: unknown }).takeDamage === 'function'
    ) as unknown as { takeDamage: (dmg: number, isHead: boolean) => void; alive: boolean };
    expect(zComp).toBeDefined();
    zComp.takeDamage(120, true);
    expect(zComp.alive).toBe(false);

    session.stepFixed(1 / 60);
    expect(latestHud.active).toBe(true);
    expect(latestHud.kills).toBe(1);
    expect(latestHud.score).toBe(150); // 100 * 1.5 headshot bonus

    session.dispose();
  });

  it('produces complete Lunity project files including Prefab, Scripts, Scene and UI HUD', () => {
    const files = buildZombieFpsInitialFiles();
    const paths = files.map(([p]) => p);
    expect(paths).toContain('Scenes/Main.luscene');
    expect(paths).toContain('Scripts/ZombieFpsPlayer.ts');
    expect(paths).toContain('Scripts/ZombieAI.ts');
    expect(paths).toContain('Prefabs/Zombie_Walker.luprefab.json');
    expect(paths).toContain('UI/GameHUD.luui.json');
  });
});

