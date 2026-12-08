import { describe, expect, it } from 'vitest';
import {
  createDefaultInputMap,
  evaluateActionStates,
  parseInputMap,
  serializeInputMap,
} from '../src/core/inputSystem';

describe('inputSystem', () => {
  it('evaluates keyboard 2D composite axes and button bindings accurately', () => {
    const map = createDefaultInputMap();
    const state = evaluateActionStates(map, new Set(['KeyW', 'KeyD', 'Space']));
    expect(state.Move).toEqual({ active: true, x: 1, y: 1 });
    expect(state.Jump.active).toBe(true);
    expect(state.Fire.active).toBe(false);
  });

  it('serializes and parses .luinput.json losslessly', () => {
    const map = createDefaultInputMap();
    const raw = serializeInputMap(map);
    const parsed = parseInputMap(raw);
    expect(parsed.actions.length).toBe(map.actions.length);
    expect(parsed.touchWidgets.length).toBe(3);
  });
});
