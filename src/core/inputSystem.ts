export type InputDeviceKind = 'keyboard' | 'mouse' | 'gamepad' | 'touch';
export type InputActionValueType = 'button' | 'axis1d' | 'axis2d';

export interface InputBinding {
  id: string;
  device: InputDeviceKind;
  control: string; // e.g., 'KeyW', 'Space', 'MouseLeft', 'GamepadA', 'TouchJoystickLeft'
  scale?: number;
  compositePart?: 'up' | 'down' | 'left' | 'right';
}

export interface InputAction {
  id: string;
  name: string;
  valueType: InputActionValueType;
  bindings: InputBinding[];
}

export interface TouchControlWidgetConfig {
  id: string;
  kind: 'joystick' | 'button';
  label: string;
  actionName: string;
  anchor: 'bottom-left' | 'bottom-right' | 'top-right';
  offsetX: number;
  offsetY: number;
  size: number;
}

export interface LuInputMapDocument {
  format: 'luinput';
  version: number;
  name: string;
  actions: InputAction[];
  touchControlsEnabled: boolean;
  touchWidgets: TouchControlWidgetConfig[];
}

export function createDefaultInputMap(): LuInputMapDocument {
  return {
    format: 'luinput',
    version: 1,
    name: 'DefaultControls',
    actions: [
      {
        id: 'act-move',
        name: 'Move',
        valueType: 'axis2d',
        bindings: [
          { id: 'b-w', device: 'keyboard', control: 'KeyW', compositePart: 'up' },
          { id: 'b-s', device: 'keyboard', control: 'KeyS', compositePart: 'down' },
          { id: 'b-a', device: 'keyboard', control: 'KeyA', compositePart: 'left' },
          { id: 'b-d', device: 'keyboard', control: 'KeyD', compositePart: 'right' },
          { id: 'b-tj', device: 'touch', control: 'TouchJoystickLeft' },
        ],
      },
      {
        id: 'act-jump',
        name: 'Jump',
        valueType: 'button',
        bindings: [
          { id: 'b-space', device: 'keyboard', control: 'Space' },
          { id: 'b-gp-a', device: 'gamepad', control: 'GamepadButton0' },
          { id: 'b-t-jump', device: 'touch', control: 'TouchButtonJump' },
        ],
      },
      {
        id: 'act-fire',
        name: 'Fire',
        valueType: 'button',
        bindings: [
          { id: 'b-lmb', device: 'mouse', control: 'MouseLeft' },
          { id: 'b-gp-rt', device: 'gamepad', control: 'GamepadRT' },
          { id: 'b-t-fire', device: 'touch', control: 'TouchButtonFire' },
        ],
      },
      {
        id: 'act-sprint',
        name: 'Sprint',
        valueType: 'button',
        bindings: [{ id: 'b-shift', device: 'keyboard', control: 'ShiftLeft' }],
      },
      {
        id: 'act-pause',
        name: 'Pause',
        valueType: 'button',
        bindings: [{ id: 'b-esc', device: 'keyboard', control: 'Escape' }],
      },
    ],
    touchControlsEnabled: true,
    touchWidgets: [
      {
        id: 'tw-move',
        kind: 'joystick',
        label: 'Move',
        actionName: 'Move',
        anchor: 'bottom-left',
        offsetX: 28,
        offsetY: 28,
        size: 110,
      },
      {
        id: 'tw-jump',
        kind: 'button',
        label: 'JUMP',
        actionName: 'Jump',
        anchor: 'bottom-right',
        offsetX: 32,
        offsetY: 32,
        size: 62,
      },
      {
        id: 'tw-fire',
        kind: 'button',
        label: 'FIRE',
        actionName: 'Fire',
        anchor: 'bottom-right',
        offsetX: 112,
        offsetY: 48,
        size: 56,
      },
    ],
  };
}

export function evaluateActionStates(
  doc: LuInputMapDocument,
  pressedControls: Set<string>
): Record<string, { active: boolean; x: number; y: number }> {
  const result: Record<string, { active: boolean; x: number; y: number }> = {};
  for (const action of doc.actions) {
    let x = 0;
    let y = 0;
    let active = false;
    for (const b of action.bindings) {
      if (!pressedControls.has(b.control)) continue;
      active = true;
      if (action.valueType === 'axis2d') {
        if (b.compositePart === 'up') y += 1;
        else if (b.compositePart === 'down') y -= 1;
        else if (b.compositePart === 'right') x += 1;
        else if (b.compositePart === 'left') x -= 1;
      } else if (action.valueType === 'axis1d') {
        x += b.scale ?? 1;
      }
    }
    result[action.name] = { active, x, y };
  }
  return result;
}

export function serializeInputMap(doc: LuInputMapDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseInputMap(raw: string): LuInputMapDocument {
  const parsed = JSON.parse(raw) as Partial<LuInputMapDocument>;
  if (parsed.format !== 'luinput' || !Array.isArray(parsed.actions)) {
    throw new Error('Invalid .luinput.json document');
  }
  return parsed as LuInputMapDocument;
}
