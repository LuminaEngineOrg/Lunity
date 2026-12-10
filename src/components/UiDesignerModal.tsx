import React, { useEffect, useRef, useState } from 'react';
import { Layout, Plus, Save, Trash2, X } from 'lucide-react';
import { UICanvas } from '@lumina-engine/core';
import {
  createWidgetTemplate,
  type UiAnchor,
  type UiRenderMode,
  type UiWidgetKind,
} from '../core/uiCanvasSystem';
import { useEditorStore } from '../store/useEditorStore';

const WIDGET_KINDS: UiWidgetKind[] = [
  'panel',
  'text',
  'button',
  'progressbar',
  'slider',
  'speedometer',
  'minimap',
];

const ANCHORS: UiAnchor[] = [
  'top-left',
  'top-center',
  'top-right',
  'center',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

export const UiDesignerModal: React.FC = () => {
  const open = useEditorStore((s) => s.uiDesignerModalOpen);
  const canvasDoc = useEditorStore((s) => s.gameUiCanvas);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setUiDesignerModalOpen = useEditorStore((s) => s.setUiDesignerModalOpen);
  const updateGameUiCanvas = useEditorStore((s) => s.updateGameUiCanvas);
  const saveGameUiToProject = useEditorStore((s) => s.saveGameUiToProject);
  const log = useEditorStore((s) => s.log);

  const [selectedId, setSelectedId] = useState<string>(canvasDoc.widgets[0]?.id ?? '');
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const uiRendererRef = useRef<UICanvas | null>(null);

  const selected = canvasDoc.widgets.find((w) => w.id === selectedId) ?? canvasDoc.widgets[0] ?? null;

  const redrawPreview = () => {
    const canvas = previewCanvasRef.current;
    const ui = uiRendererRef.current;
    if (!canvas || !ui) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, ui.width);
    const h = Math.max(1, ui.height);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Draw backdrop gradient directly on canvas
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0b101b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle canvas grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    ui.renderToContext(ctx, w, h, { includeCursor: true, clear: false });
  };

  useEffect(() => {
    if (!open) return;
    const wrap = previewWrapRef.current;
    if (!wrap) return;

    const ui = new UICanvas(null, {
      width: Math.max(wrap.clientWidth, 320),
      height: Math.max(wrap.clientHeight, 260),
      enableWebGLComposite: false,
    });
    uiRendererRef.current = ui;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || !uiRendererRef.current) return;
      uiRendererRef.current.setSize(Math.max(rect.width, 160), Math.max(rect.height, 160));
      redrawPreview();
    });
    ro.observe(wrap);

    return () => {
      ro.disconnect();
      ui.dispose();
      uiRendererRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !uiRendererRef.current) return;
    const ui = uiRendererRef.current;
    ui.loadDocument({ ...canvasDoc, showInGameView: true });
    ui.selectedWidgetId = selected?.id ?? null;
    redrawPreview();
  }, [open, canvasDoc, selected?.id]);

  if (!open) return null;

  const updateSelected = (patch: Record<string, unknown>) => {
    if (!selected) return;
    updateGameUiCanvas({
      ...canvasDoc,
      widgets: canvasDoc.widgets.map((w) => (w.id === selected.id ? { ...w, ...patch } : w)),
    });
  };

  const getLocalCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  return (
    <div className="modal-backdrop" onClick={() => setUiDesignerModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(880px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layout size={16} style={{ color: '#38bdf8' }} />
            <strong>Game UI Canvas / HUD Designer (.luui.json)</strong>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
              <input
                type="checkbox"
                checked={canvasDoc.showInGameView}
                onChange={(e) =>
                  updateGameUiCanvas({ ...canvasDoc, showInGameView: e.target.checked })
                }
              />
              <span>Show in Game View</span>
            </label>
            <select
              className="select-compact"
              value={canvasDoc.renderMode}
              onChange={(e) =>
                updateGameUiCanvas({ ...canvasDoc, renderMode: e.target.value as UiRenderMode })
              }
            >
              <option value="screen-overlay">Screen Space Overlay</option>
              <option value="world-space">World Space UI</option>
            </select>
            <button
              className="icon-btn primary"
              disabled={!activeProject}
              onClick={() => void saveGameUiToProject()}
            >
              <Save size={12} />
              <span>Save .luui</span>
            </button>
            <button className="icon-btn" onClick={() => setUiDesignerModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 270px', minHeight: 400, maxHeight: '76vh' }}>
          {/* Interactive 2D Canvas Preview (rendered via LuminaEngine UICanvas) */}
          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {WIDGET_KINDS.map((k) => (
                <button
                  key={k}
                  className="icon-btn"
                  onClick={() => {
                    const w = createWidgetTemplate(k);
                    updateGameUiCanvas({ ...canvasDoc, widgets: [...canvasDoc.widgets, w] });
                    setSelectedId(w.id);
                  }}
                >
                  <Plus size={11} />
                  <span>{k}</span>
                </button>
              ))}
            </div>

            <div
              ref={previewWrapRef}
              style={{
                flex: 1,
                minHeight: 310,
                position: 'relative',
                borderRadius: 8,
                border: '1px solid var(--border-strong)',
                overflow: 'hidden',
              }}
            >
              <canvas
                ref={previewCanvasRef}
                style={{
                  display: 'block',
                  width: '100%',
                  height: '100%',
                  cursor: 'none',
                }}
                onMouseEnter={(e) => {
                  const ui = uiRendererRef.current;
                  if (!ui) return;
                  const { x, y } = getLocalCoords(e);
                  ui.setCursorVisible(true);
                  ui.handlePointerMove(x, y);
                  redrawPreview();
                }}
                onMouseLeave={() => {
                  const ui = uiRendererRef.current;
                  if (!ui) return;
                  ui.setCursorVisible(false);
                  ui.hoveredWidgetId = null;
                  ui.draggingSliderId = null;
                  redrawPreview();
                }}
                onMouseMove={(e) => {
                  const ui = uiRendererRef.current;
                  if (!ui) return;
                  const { x, y } = getLocalCoords(e);
                  ui.setCursorVisible(true);
                  const prevSliderVal = selected?.kind === 'slider' ? ui.getWidget(selected.id)?.value : null;
                  ui.handlePointerMove(x, y);
                  if (selected?.kind === 'slider') {
                    const nextVal = ui.getWidget(selected.id)?.value;
                    if (typeof nextVal === 'number' && nextVal !== prevSliderVal) {
                      updateSelected({ value: nextVal });
                    }
                  }
                  redrawPreview();
                }}
                onMouseDown={(e) => {
                  const ui = uiRendererRef.current;
                  if (!ui) return;
                  const { x, y } = getLocalCoords(e);
                  const anyHit = ui.hitTest(x, y, false);
                  if (anyHit?.widget) {
                    setSelectedId(anyHit.widget.id);
                    ui.selectedWidgetId = anyHit.widget.id;
                  }
                  ui.handlePointerDown(x, y, e.button);
                  redrawPreview();
                }}
                onMouseUp={(e) => {
                  const ui = uiRendererRef.current;
                  if (!ui) return;
                  const { x, y } = getLocalCoords(e);
                  const res = ui.handlePointerUp(x, y, e.button);
                  if (res.signal) {
                    log('info', `[Canvas UI EventBus] Emitted "${res.signal}"`, 'Lunity.UI');
                  }
                  redrawPreview();
                }}
              />
            </div>
          </div>

          {/* Right Widget Inspector */}
          <div style={{ borderLeft: '1px solid var(--border)', padding: 12, overflow: 'auto' }}>
            {selected ? (
              <>
                <div className="inspector-section-title">
                  <span>Widget: {selected.kind}</span>
                  <button
                    className="tree-mini-btn"
                    onClick={() =>
                      updateGameUiCanvas({
                        ...canvasDoc,
                        widgets: canvasDoc.widgets.filter((w) => w.id !== selected.id),
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <div className="prop-row">
                  <span>Name</span>
                  <input
                    className="field-input"
                    style={{ width: 130 }}
                    value={selected.name}
                    onChange={(e) => updateSelected({ name: e.target.value })}
                  />
                </div>
                <div className="prop-row">
                  <span>Text</span>
                  <input
                    className="field-input"
                    style={{ width: 130 }}
                    value={selected.text}
                    onChange={(e) => updateSelected({ text: e.target.value })}
                  />
                </div>
                <div className="prop-row">
                  <span>Anchor</span>
                  <select
                    className="select-compact"
                    value={selected.anchor}
                    onChange={(e) => updateSelected({ anchor: e.target.value })}
                  >
                    {ANCHORS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="prop-row">
                  <span>Offset X / Y</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 58 }}
                      value={selected.offsetX}
                      onChange={(e) => updateSelected({ offsetX: Number(e.target.value) || 0 })}
                    />
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 58 }}
                      value={selected.offsetY}
                      onChange={(e) => updateSelected({ offsetY: Number(e.target.value) || 0 })}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <span>Size W / H</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 58 }}
                      value={selected.width}
                      onChange={(e) => updateSelected({ width: Math.max(16, Number(e.target.value) || 60) })}
                    />
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 58 }}
                      value={selected.height}
                      onChange={(e) => updateSelected({ height: Math.max(16, Number(e.target.value) || 24) })}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <span>Value</span>
                  <input
                    type="number"
                    className="field-input"
                    style={{ width: 80 }}
                    value={selected.value}
                    onChange={(e) => updateSelected({ value: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="prop-row">
                  <span>Color</span>
                  <input
                    type="color"
                    value={selected.bgColor.startsWith('#') ? selected.bgColor : '#2563eb'}
                    onChange={(e) => updateSelected({ bgColor: e.target.value })}
                  />
                </div>
                <div className="prop-row">
                  <span>EventBus Signal</span>
                  <input
                    className="field-input"
                    style={{ width: 120 }}
                    value={selected.eventBinding}
                    onChange={(e) => updateSelected({ eventBinding: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>Add or select a HUD widget.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
