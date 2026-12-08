import React, { useState } from 'react';
import { Layout, Plus, Save, Trash2, X } from 'lucide-react';
import {
  computeWidgetAnchorStyle,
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

  if (!open) return null;

  const selected = canvasDoc.widgets.find((w) => w.id === selectedId) ?? canvasDoc.widgets[0] ?? null;

  const updateSelected = (patch: Record<string, unknown>) => {
    if (!selected) return;
    updateGameUiCanvas({
      ...canvasDoc,
      widgets: canvasDoc.widgets.map((w) => (w.id === selected.id ? { ...w, ...patch } : w)),
    });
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
          {/* Interactive 2D Canvas Preview */}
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
              style={{
                flex: 1,
                minHeight: 310,
                position: 'relative',
                borderRadius: 8,
                background: 'radial-gradient(circle at 50% 45%, #1e293b 0%, #0b101b 100%)',
                border: '1px solid var(--border-strong)',
                overflow: 'hidden',
              }}
            >
              {canvasDoc.widgets
                .filter((w) => w.visible)
                .map((w) => {
                  const isSel = w.id === selected?.id;
                  const style = computeWidgetAnchorStyle(w) as React.CSSProperties;
                  return (
                    <div
                      key={w.id}
                      style={{
                        ...style,
                        borderRadius: 5,
                        border: isSel ? '2px solid #4f8cff' : '1px solid rgba(255,255,255,0.2)',
                        background: w.kind === 'progressbar' ? 'rgba(15,23,42,0.85)' : w.bgColor,
                        color: w.textColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        overflow: 'hidden',
                      }}
                      onClick={() => {
                        setSelectedId(w.id);
                        if (w.kind === 'button') {
                          log('info', `[HUD EventBus] Emitted "${w.eventBinding}"`, 'Lunity.UI');
                        }
                      }}
                    >
                      {w.kind === 'progressbar' ? (
                        <>
                          <div
                            style={{
                              position: 'absolute',
                              left: 0,
                              top: 0,
                              bottom: 0,
                              width: `${Math.max(0, Math.min(100, w.value))}%`,
                              background: w.bgColor,
                            }}
                          />
                          <span style={{ position: 'relative', zIndex: 2 }}>{w.text}</span>
                        </>
                      ) : w.kind === 'speedometer' ? (
                        <div style={{ textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                          <div style={{ fontSize: 16, lineHeight: 1.1 }}>{w.value}</div>
                          <div style={{ fontSize: 9, opacity: 0.7 }}>{w.text}</div>
                        </div>
                      ) : (
                        <span>{w.text || w.name}</span>
                      )}
                    </div>
                  );
                })}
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
