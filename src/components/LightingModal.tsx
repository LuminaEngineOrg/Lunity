import React from 'react';
import { Sparkles, Sun, X } from 'lucide-react';
import {
  LUMINA_ENV_PRESET_LIST,
  type LuminaEnvPresetId,
  type ToneMappingPreset,
} from '../core/graphicsSettings';
import { useEditorStore } from '../store/useEditorStore';

export const LightingModal: React.FC = () => {
  const open = useEditorStore((s) => s.lightingModalOpen);
  const lighting = useEditorStore((s) => s.lightingState);
  const setLightingModalOpen = useEditorStore((s) => s.setLightingModalOpen);
  const applyLightingPreset = useEditorStore((s) => s.applyLightingPreset);
  const updateLightingState = useEditorStore((s) => s.updateLightingState);
  const updatePostProcessing = useEditorStore((s) => s.updatePostProcessing);

  if (!open) return null;
  const pp = lighting.postProcessing;

  return (
    <div className="modal-backdrop" onClick={() => setLightingModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(680px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sun size={16} style={{ color: 'var(--accent-warn)' }} />
            <strong>Lighting, Environment Presets &amp; Post-Processing Stack</strong>
          </div>
          <button className="icon-btn" onClick={() => setLightingModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16, maxHeight: '78vh', overflow: 'auto' }}>
          {/* LuBench / LuminaEngine Environment Presets */}
          <div className="inspector-section">
            <div className="inspector-section-title">
              <span>Environment Presets (Synced with LuBench)</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {LUMINA_ENV_PRESET_LIST.map((preset) => (
                <button
                  key={preset.id}
                  className={`template-card ${lighting.envPresetId === preset.id ? 'selected' : ''}`}
                  style={{ marginBottom: 0, padding: '8px 10px' }}
                  onClick={() => applyLightingPreset(preset.id as LuminaEnvPresetId)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 3,
                        background: preset.bgColor,
                        border: '1px solid var(--border-strong)',
                        flexShrink: 0,
                      }}
                    />
                    <strong style={{ fontSize: 11 }}>{preset.label}</strong>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Ambient & Fog */}
          <div className="inspector-section">
            <div className="inspector-section-title">Atmosphere &amp; Fog</div>
            <div className="prop-row">
              <span>Background Sky Color</span>
              <input
                type="color"
                value={lighting.bgColor}
                onChange={(e) => updateLightingState({ bgColor: e.target.value })}
              />
            </div>
            <div className="prop-row">
              <span>Ambient Light Color</span>
              <input
                type="color"
                value={lighting.ambientColor}
                onChange={(e) => updateLightingState({ ambientColor: e.target.value })}
              />
            </div>
            <div className="prop-row">
              <span>Ambient Intensity ({lighting.ambientIntensity.toFixed(2)})</span>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.05}
                value={lighting.ambientIntensity}
                onChange={(e) => updateLightingState({ ambientIntensity: Number(e.target.value) })}
              />
            </div>
            <label className="prop-row" style={{ cursor: 'pointer' }}>
              <span>Enable Linear Fog</span>
              <input
                type="checkbox"
                checked={lighting.fogEnabled}
                onChange={(e) => updateLightingState({ fogEnabled: e.target.checked })}
              />
            </label>
            {lighting.fogEnabled && (
              <>
                <div className="prop-row">
                  <span>Fog Color</span>
                  <input
                    type="color"
                    value={lighting.fogColor}
                    onChange={(e) => updateLightingState({ fogColor: e.target.value })}
                  />
                </div>
                <div className="prop-row">
                  <span>Fog Near / Far</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 70 }}
                      value={lighting.fogNear}
                      onChange={(e) => updateLightingState({ fogNear: Number(e.target.value) || 0 })}
                    />
                    <input
                      type="number"
                      className="field-input"
                      style={{ width: 70 }}
                      value={lighting.fogFar}
                      onChange={(e) => updateLightingState({ fogFar: Number(e.target.value) || 50 })}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Post-Processing Volume Stack */}
          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={12} />
                Post-Processing Volume Stack
              </span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={pp.enabled}
                  onChange={(e) => updatePostProcessing({ enabled: e.target.checked })}
                />
                <span>Active</span>
              </label>
            </div>

            <div className="prop-row">
              <span>Tone Mapping</span>
              <select
                className="select-compact"
                value={pp.toneMapping}
                onChange={(e) =>
                  updatePostProcessing({ toneMapping: e.target.value as ToneMappingPreset })
                }
              >
                <option value="aces">ACES Filmic</option>
                <option value="agx">AgX</option>
                <option value="neutral">Neutral</option>
                <option value="reinhard">Reinhard</option>
              </select>
            </div>

            <div className="prop-row">
              <span>Exposure ({pp.exposure.toFixed(2)})</span>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={pp.exposure}
                onChange={(e) => updatePostProcessing({ exposure: Number(e.target.value) })}
              />
            </div>

            <label className="prop-row" style={{ cursor: 'pointer' }}>
              <span>Bloom Pass</span>
              <input
                type="checkbox"
                checked={pp.bloomEnabled}
                onChange={(e) => updatePostProcessing({ bloomEnabled: e.target.checked })}
              />
            </label>
            {pp.bloomEnabled && (
              <div className="prop-row">
                <span>Bloom Strength ({pp.bloomStrength.toFixed(2)})</span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={pp.bloomStrength}
                  onChange={(e) => updatePostProcessing({ bloomStrength: Number(e.target.value) })}
                />
              </div>
            )}

            <label className="prop-row" style={{ cursor: 'pointer' }}>
              <span>Vignette</span>
              <input
                type="checkbox"
                checked={pp.vignetteEnabled}
                onChange={(e) => updatePostProcessing({ vignetteEnabled: e.target.checked })}
              />
            </label>

            <div className="prop-row">
              <span>Color Grading Saturation ({pp.saturation.toFixed(2)})</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={pp.saturation}
                onChange={(e) => updatePostProcessing({ saturation: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

