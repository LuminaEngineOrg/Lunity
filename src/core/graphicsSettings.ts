import * as THREE from 'three';
import {
  ENVIRONMENT_PRESETS,
  resolveToneMapping,
  validateGLSL,
} from '@lumina-engine/core';

export type ToneMappingPreset = 'aces' | 'agx' | 'neutral' | 'reinhard';
export type LuminaEnvPresetId =
  | 'studio_softbox'
  | 'daylight_sky'
  | 'sunset_golden'
  | 'neon_garage'
  | 'warehouse'
  | 'night_moon';

export interface PostProcessingSettings {
  enabled: boolean;
  toneMapping: ToneMappingPreset;
  exposure: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  vignetteEnabled: boolean;
  vignetteIntensity: number;
  saturation: number;
  contrast: number;
}

export interface LightingEnvironmentState {
  envPresetId: LuminaEnvPresetId;
  bgColor: string;
  ambientColor: string;
  ambientIntensity: number;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  postProcessing: PostProcessingSettings;
}

export const LUMINA_ENV_PRESET_LIST: Array<{
  id: LuminaEnvPresetId;
  label: string;
  bgColor: string;
}> = Object.values(ENVIRONMENT_PRESETS).map((p) => ({
  id: p.id as LuminaEnvPresetId,
  label: p.label,
  bgColor: p.bgColor,
}));

export function createDefaultLightingState(): LightingEnvironmentState {
  return {
    envPresetId: 'studio_softbox',
    bgColor: '#1b202b',
    ambientColor: '#d6e4ff',
    ambientIntensity: 0.65,
    fogEnabled: false,
    fogColor: '#1b202b',
    fogNear: 28,
    fogFar: 120,
    postProcessing: {
      enabled: true,
      toneMapping: 'aces',
      exposure: 1.05,
      bloomEnabled: false,
      bloomStrength: 0.45,
      bloomRadius: 0.35,
      bloomThreshold: 0.85,
      vignetteEnabled: false,
      vignetteIntensity: 0.28,
      saturation: 1.0,
      contrast: 1.0,
    },
  };
}

export function applyEnvironmentPresetToState(
  current: LightingEnvironmentState,
  presetId: LuminaEnvPresetId
): LightingEnvironmentState {
  const preset = ENVIRONMENT_PRESETS[presetId];
  if (!preset) return current;
  return {
    ...current,
    envPresetId: presetId,
    bgColor: preset.bgColor,
    ambientColor: preset.lights?.hemi?.skyColor ?? current.ambientColor,
    ambientIntensity: preset.lights?.hemi?.intensity ?? current.ambientIntensity,
    fogEnabled: Boolean(preset.fog),
    fogColor:
      typeof preset.fog?.color === 'string'
        ? preset.fog.color
        : preset.bgColor,
    fogNear: preset.fog?.near ?? 28,
    fogFar: preset.fog?.far ?? 120,
    postProcessing: {
      ...current.postProcessing,
      toneMapping: (preset.toneMapping as ToneMappingPreset) ?? current.postProcessing.toneMapping,
      exposure: preset.exposure ?? current.postProcessing.exposure,
    },
  };
}

export function getThreeToneMapping(mode: ToneMappingPreset): THREE.ToneMapping {
  return resolveToneMapping(mode) as THREE.ToneMapping;
}

export function checkGlslShaderCode(vertex: string, fragment: string): {
  valid: boolean;
  errors: string[];
} {
  const res = validateGLSL(vertex, fragment);
  const errors = Array.isArray(res.errors)
    ? res.errors.map((e) =>
        typeof e === 'string' ? e : e.message ?? JSON.stringify(e)
      )
    : [];
  return {
    valid: Boolean(res.valid),
    errors,
  };
}
