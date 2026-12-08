import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyEnvironmentPresetToState,
  checkGlslShaderCode,
  createDefaultLightingState,
  getThreeToneMapping,
  LUMINA_ENV_PRESET_LIST,
} from '../src/core/graphicsSettings';
import { SAMPLE_LUBENCH_HOLO_SHADER } from '../src/core/luBenchBridge';

describe('graphicsSettings', () => {
  it('exposes all 6 LuBench-compatible LuminaEngine environment presets', () => {
    expect(LUMINA_ENV_PRESET_LIST.length).toBeGreaterThanOrEqual(6);
    const base = createDefaultLightingState();
    const sunset = applyEnvironmentPresetToState(base, 'sunset_golden');
    expect(sunset.envPresetId).toBe('sunset_golden');
    expect(sunset.fogEnabled).toBe(true);
    expect(sunset.bgColor).toBe('#2d1c2e');
  });

  it('resolves Tone Mapping modes and validates LuBench GLSL shaders', () => {
    expect(getThreeToneMapping('aces')).toBe(THREE.ACESFilmicToneMapping);
    expect(getThreeToneMapping('reinhard')).toBe(THREE.ReinhardToneMapping);

    const ok = checkGlslShaderCode(
      SAMPLE_LUBENCH_HOLO_SHADER.vertexShader,
      SAMPLE_LUBENCH_HOLO_SHADER.fragmentShader
    );
    expect(ok.valid).toBe(true);

    const bad = checkGlslShaderCode('', 'not valid glsl');
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });
});

