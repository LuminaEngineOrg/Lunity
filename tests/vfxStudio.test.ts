import { describe, expect, it } from 'vitest';
import {
  buildVfxSceneNode,
  sampleVfxColorHex,
  sampleVfxSize,
  VFX_PRESETS,
} from '../src/core/vfxStudio';

describe('vfxStudio', () => {
  it('evaluates sizeOverLifetime curves and colorOverLifetime gradients via LuminaEngine', () => {
    const fire = VFX_PRESETS.fire;
    expect(sampleVfxSize(fire, 0)).toBeCloseTo(0.3, 2);
    expect(sampleVfxSize(fire, 0.35)).toBeCloseTo(1.0, 2);
    expect(sampleVfxColorHex(fire, 0)).toMatch(/^#[0-9a-f]{6}$/i);

    const node = buildVfxSceneNode(VFX_PRESETS.magic);
    expect(node.components[0].type).toBe('ParticleSystem');
    expect(node.components[0].props.preset).toBe('magic');
  });
});
