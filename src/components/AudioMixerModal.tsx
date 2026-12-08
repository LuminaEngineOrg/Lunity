import React, { useState } from 'react';
import { Play, Plus, Save, Volume2, X } from 'lucide-react';
import {
  applyMixerSnapshot,
  computeEffectiveBusGain,
  DEFAULT_SOUND_PRESETS,
  previewProceduralSound,
  type AudioSnapshotId,
  type ProceduralSoundPreset,
  type ProceduralSoundSpec,
} from '../core/audioMixer';
import { useEditorStore } from '../store/useEditorStore';

export const AudioMixerModal: React.FC = () => {
  const open = useEditorStore((s) => s.audioModalOpen);
  const mixer = useEditorStore((s) => s.audioMixer);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setAudioModalOpen = useEditorStore((s) => s.setAudioModalOpen);
  const updateAudioMixer = useEditorStore((s) => s.updateAudioMixer);
  const saveProceduralSoundToProject = useEditorStore((s) => s.saveProceduralSoundToProject);

  const [newBusName, setNewBusName] = useState('');
  const [soundSpec, setSoundSpec] = useState<ProceduralSoundSpec>(DEFAULT_SOUND_PRESETS.laser);

  if (!open) return null;

  const handleAddBus = () => {
    const clean = newBusName.trim();
    if (!clean) return;
    const id = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (mixer.buses.some((b) => b.id === id)) return;
    updateAudioMixer({
      ...mixer,
      buses: [...mixer.buses, { id, name: clean, volume: 0.85, muted: false, solo: false }],
    });
    setNewBusName('');
  };

  return (
    <div className="modal-backdrop" onClick={() => setAudioModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(780px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Volume2 size={16} style={{ color: '#c084fc' }} />
            <strong>Audio Mixer &amp; Procedural Sound Lab (AudioEngine)</strong>
          </div>
          <button className="icon-btn" onClick={() => setAudioModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16, maxHeight: '76vh', overflow: 'auto' }}>
          {/* Snapshots & Buses */}
          <div className="inspector-section">
            <div className="inspector-section-title">
              <span>Mixer Buses &amp; Snapshots</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['gameplay', 'pause', 'underwater'] as AudioSnapshotId[]).map((snap) => (
                  <button
                    key={snap}
                    className={`icon-btn ${mixer.activeSnapshot === snap ? 'primary' : ''}`}
                    onClick={() => updateAudioMixer(applyMixerSnapshot(mixer, snap))}
                  >
                    {snap}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 8 }}>
              {mixer.buses.map((bus) => {
                const eff = computeEffectiveBusGain(mixer.buses, bus.id);
                return (
                  <div
                    key={bus.id}
                    style={{
                      padding: 10,
                      borderRadius: 6,
                      background: 'var(--bg-root)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong>{bus.name}</strong>
                      <span className="tree-tag">{Math.round(eff * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={bus.volume}
                      style={{ width: '100%' }}
                      onChange={(e) =>
                        updateAudioMixer({
                          ...mixer,
                          buses: mixer.buses.map((b) =>
                            b.id === bus.id ? { ...b, volume: Number(e.target.value) } : b
                          ),
                        })
                      }
                    />
                    <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                      <button
                        className={`icon-btn ${bus.muted ? 'primary' : ''}`}
                        style={{ flex: 1 }}
                        onClick={() =>
                          updateAudioMixer({
                            ...mixer,
                            buses: mixer.buses.map((b) =>
                              b.id === bus.id ? { ...b, muted: !b.muted } : b
                            ),
                          })
                        }
                      >
                        Mute
                      </button>
                      {bus.id !== 'master' && (
                        <button
                          className={`icon-btn ${bus.solo ? 'primary' : ''}`}
                          style={{ flex: 1 }}
                          onClick={() =>
                            updateAudioMixer({
                              ...mixer,
                              buses: mixer.buses.map((b) =>
                                b.id === bus.id ? { ...b, solo: !b.solo } : b
                              ),
                            })
                          }
                        >
                          Solo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <input
                className="field-input"
                style={{ maxWidth: 200 }}
                placeholder="Custom bus (e.g. Ambience)"
                value={newBusName}
                onChange={(e) => setNewBusName(e.target.value)}
              />
              <button className="icon-btn" onClick={handleAddBus}>
                <Plus size={12} />
                <span>Add Bus</span>
              </button>
            </div>
          </div>

          {/* Procedural Sound Lab */}
          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">
              <span>Procedural Sound Lab (Web Audio / createProceduralSound)</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="icon-btn primary" onClick={() => previewProceduralSound(soundSpec)}>
                  <Play size={12} />
                  <span>Preview Sound</span>
                </button>
                <button
                  className="icon-btn"
                  disabled={!activeProject}
                  onClick={() => void saveProceduralSoundToProject(soundSpec)}
                >
                  <Save size={12} />
                  <span>Save .lusound</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              {(Object.keys(DEFAULT_SOUND_PRESETS) as ProceduralSoundPreset[]).map((p) => (
                <button
                  key={p}
                  className={`icon-btn ${soundSpec.preset === p ? 'primary' : ''}`}
                  onClick={() => setSoundSpec({ ...DEFAULT_SOUND_PRESETS[p] })}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="inspector-grid-2">
              <div className="prop-row">
                <span>Waveform</span>
                <select
                  className="select-compact"
                  value={soundSpec.waveform}
                  onChange={(e) =>
                    setSoundSpec({ ...soundSpec, waveform: e.target.value as OscillatorType })
                  }
                >
                  <option value="sine">Sine</option>
                  <option value="square">Square</option>
                  <option value="sawtooth">Sawtooth</option>
                  <option value="triangle">Triangle</option>
                </select>
              </div>
              <div className="prop-row">
                <span>Duration (s)</span>
                <input
                  type="number"
                  step={0.02}
                  min={0.03}
                  max={3}
                  className="field-input"
                  style={{ width: 80 }}
                  value={soundSpec.durationSec}
                  onChange={(e) =>
                    setSoundSpec({ ...soundSpec, durationSec: Number(e.target.value) || 0.1 })
                  }
                />
              </div>
              <div className="prop-row">
                <span>Start Freq (Hz)</span>
                <input
                  type="number"
                  step={10}
                  className="field-input"
                  style={{ width: 80 }}
                  value={soundSpec.frequencyHz}
                  onChange={(e) =>
                    setSoundSpec({ ...soundSpec, frequencyHz: Number(e.target.value) || 100 })
                  }
                />
              </div>
              <div className="prop-row">
                <span>End Freq (Hz)</span>
                <input
                  type="number"
                  step={10}
                  className="field-input"
                  style={{ width: 80 }}
                  value={soundSpec.endFrequencyHz}
                  onChange={(e) =>
                    setSoundSpec({ ...soundSpec, endFrequencyHz: Number(e.target.value) || 60 })
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
