export { computeWidgetRect, drawGameCursor, UICanvas } from '@lumina-engine/core';

export type UiRenderMode = 'screen-overlay' | 'world-space';
export type UiWidgetKind =
  | 'panel'
  | 'text'
  | 'button'
  | 'progressbar'
  | 'slider'
  | 'speedometer'
  | 'minimap';

export type UiAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface UiWidgetNode {
  id: string;
  kind: UiWidgetKind;
  name: string;
  anchor: UiAnchor;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  text: string;
  bgColor: string;
  textColor: string;
  value: number; // 0..100 for progressbar/slider/speedometer
  eventBinding: string; // EventBus event emitted on click/change
  visible: boolean;
}

export interface GameUiCanvasDoc {
  format: 'luui';
  version: number;
  name: string;
  renderMode: UiRenderMode;
  showInGameView: boolean;
  widgets: UiWidgetNode[];
}

export function createDefaultGameUiCanvas(): GameUiCanvasDoc {
  return {
    format: 'luui',
    version: 1,
    name: 'MainHUD',
    renderMode: 'screen-overlay',
    showInGameView: true,
    widgets: [
      {
        id: 'ui-hp',
        kind: 'progressbar',
        name: 'Health Bar',
        anchor: 'top-left',
        offsetX: 14,
        offsetY: 40,
        width: 170,
        height: 22,
        text: 'HP 86%',
        bgColor: '#16a34a',
        textColor: '#ffffff',
        value: 86,
        eventBinding: 'hud:healthChanged',
        visible: true,
      },
      {
        id: 'ui-speed',
        kind: 'speedometer',
        name: 'Speedometer',
        anchor: 'bottom-right',
        offsetX: 14,
        offsetY: 14,
        width: 118,
        height: 44,
        text: 'KM/H',
        bgColor: 'rgba(15, 23, 42, 0.78)',
        textColor: '#38bdf8',
        value: 142,
        eventBinding: 'vehicle:speed',
        visible: true,
      },
      {
        id: 'ui-pause-btn',
        kind: 'button',
        name: 'Pause Button',
        anchor: 'bottom-left',
        offsetX: 14,
        offsetY: 14,
        width: 96,
        height: 28,
        text: 'PAUSE',
        bgColor: '#2563eb',
        textColor: '#ffffff',
        value: 0,
        eventBinding: 'ui:togglePause',
        visible: true,
      },
    ],
  };
}

export function createWidgetTemplate(kind: UiWidgetKind): UiWidgetNode {
  const id = `ui-${kind}-${Date.now().toString(36)}`;
  const defaults: Record<UiWidgetKind, Partial<UiWidgetNode>> = {
    panel: { name: 'Panel', width: 180, height: 90, text: '', bgColor: 'rgba(15, 23, 42, 0.72)' },
    text: { name: 'Label', width: 150, height: 26, text: 'SCORE: 1000', bgColor: 'transparent' },
    button: { name: 'Action Button', width: 116, height: 32, text: 'START', bgColor: '#4f8cff', eventBinding: 'ui:onClick' },
    progressbar: { name: 'Stamina Bar', width: 160, height: 20, text: 'STAMINA', bgColor: '#f59e0b', value: 72 },
    slider: { name: 'Volume Slider', width: 150, height: 24, text: 'SFX', bgColor: '#334155', value: 65 },
    speedometer: { name: 'Speedometer', width: 118, height: 44, text: 'KM/H', bgColor: 'rgba(15, 23, 42, 0.8)', value: 98 },
    minimap: { name: 'Minimap', width: 96, height: 96, text: 'MAP', bgColor: 'rgba(15, 23, 42, 0.82)' },
  };
  return {
    id,
    kind,
    name: defaults[kind].name ?? kind,
    anchor: 'center',
    offsetX: 0,
    offsetY: 0,
    width: defaults[kind].width ?? 120,
    height: defaults[kind].height ?? 32,
    text: defaults[kind].text ?? kind,
    bgColor: defaults[kind].bgColor ?? '#1e293b',
    textColor: '#f8fafc',
    value: defaults[kind].value ?? 50,
    eventBinding: defaults[kind].eventBinding ?? `ui:${kind}`,
    visible: true,
  };
}

export function computeWidgetAnchorStyle(widget: UiWidgetNode): Record<string, string | number> {
  const base: Record<string, string | number> = {
    position: 'absolute',
    width: widget.width,
    height: widget.height,
  };
  switch (widget.anchor) {
    case 'top-left':
      return { ...base, left: widget.offsetX, top: widget.offsetY };
    case 'top-center':
      return { ...base, left: `calc(50% + ${widget.offsetX}px)`, top: widget.offsetY, transform: 'translateX(-50%)' };
    case 'top-right':
      return { ...base, right: widget.offsetX, top: widget.offsetY };
    case 'bottom-left':
      return { ...base, left: widget.offsetX, bottom: widget.offsetY };
    case 'bottom-center':
      return { ...base, left: `calc(50% + ${widget.offsetX}px)`, bottom: widget.offsetY, transform: 'translateX(-50%)' };
    case 'bottom-right':
      return { ...base, right: widget.offsetX, bottom: widget.offsetY };
    case 'center':
    default:
      return {
        ...base,
        left: `calc(50% + ${widget.offsetX}px)`,
        top: `calc(50% + ${widget.offsetY}px)`,
        transform: 'translate(-50%, -50%)',
      };
  }
}
