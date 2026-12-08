import React from 'react';
import { Activity, Shield, X } from 'lucide-react';
import { DEFAULT_LAYERS } from '../core/componentRegistry';
import type { BroadphaseMode } from '../core/physicsSettings';
import { useEditorStore } from '../store/useEditorStore';

export const PhysicsSettingsModal: React.FC = () => {
  const open = useEditorStore((s) => s.physicsModalOpen);
  const physics = useEditorStore((s) => s.physicsSettings);
  const setPhysicsModalOpen = useEditorStore((s) => s.setPhysicsModalOpen);
  const updatePhysicsSettings = useEditorStore((s) => s.updatePhysicsSettings);
  const togglePhysicsLayerCollision = useEditorStore((s) => s.togglePhysicsLayerCollision);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setPhysicsModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(720px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={16} style={{ color: 'var(--accent-green)' }} />
            <strong>Physics 2.0 Settings, Collision Matrix &amp; Debugger</strong>
          </div>
          <button className="icon-btn" onClick={() => setPhysicsModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16, maxHeight: '78vh', overflow: 'auto' }}>
          <div className="inspector-section">
            <div className="inspector-section-title">LuminaEngine PhysicsEngine Solver</div>
            <div className="vec3-row">
              <span style={{ color: 'var(--text-muted)' }}>Gravity</span>
              {([0, 1, 2] as const).map((i) => (
                <input
                  key={i}
                  type="number"
                  step={0.5}
                  className="field-input"
                  value={physics.gravity[i]}
                  onChange={(e) => {
                    const next: [number, number, number] = [...physics.gravity];
                    next[i] = Number(e.target.value) || 0;
                    updatePhysicsSettings({ gravity: next });
                  }}
                />
              ))}
            </div>

            <div className="prop-row" style={{ marginTop: 8 }}>
              <span>Fixed Timestep Rate</span>
              <select
                className="select-compact"
                value={physics.fixedStepHz}
                onChange={(e) =>
                  updatePhysicsSettings({
                    fixedStepHz: Number(e.target.value) as 30 | 60 | 90 | 120,
                  })
                }
              >
                <option value={30}>30 Hz (0.033s)</option>
                <option value={60}>60 Hz (0.0167s)</option>
                <option value={90}>90 Hz (0.0111s)</option>
                <option value={120}>120 Hz (0.0083s)</option>
              </select>
            </div>

            <div className="prop-row">
              <span>Spatial Broadphase</span>
              <select
                className="select-compact"
                value={physics.broadphase}
                onChange={(e) =>
                  updatePhysicsSettings({ broadphase: e.target.value as BroadphaseMode })
                }
              >
                <option value="spatial-hash">SpatialHashGrid (Uniform Grid)</option>
                <option value="octree">Octree (Hierarchical Worlds)</option>
              </select>
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Activity size={12} />
                Scene Physics Debugger Overlays
              </span>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={physics.debugShowColliders}
                  onChange={(e) => updatePhysicsSettings({ debugShowColliders: e.target.checked })}
                />
                <span>Collider Wireframes &amp; Triggers</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={physics.debugShowJoints}
                  onChange={(e) => updatePhysicsSettings({ debugShowJoints: e.target.checked })}
                />
                <span>Joint Anchors, Axes &amp; Springs</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={physics.debugShowBroadphase}
                  onChange={(e) => updatePhysicsSettings({ debugShowBroadphase: e.target.checked })}
                />
                <span>Broadphase AABB Bounds</span>
              </label>
            </div>
          </div>

          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">Layer Collision Matrix (CollisionLayers)</div>
            <div style={{ overflowX: 'auto' }}>
              <table className="collision-matrix-table">
                <thead>
                  <tr>
                    <th />
                    {DEFAULT_LAYERS.map((name, idx) => (
                      <th key={name} title={`Layer ${idx}: ${name}`}>
                        {name.slice(0, 6)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DEFAULT_LAYERS.map((rowName, r) => (
                    <tr key={rowName}>
                      <td className="matrix-row-label">
                        {r}: {rowName}
                      </td>
                      {DEFAULT_LAYERS.map((colName, c) => (
                        <td key={colName} style={{ textAlign: 'center' }}>
                          {c >= r ? (
                            <input
                              type="checkbox"
                              checked={Boolean(physics.collisionMatrix[r]?.[c])}
                              onChange={() => togglePhysicsLayerCollision(r, c)}
                              title={`${rowName} ↔ ${colName}`}
                            />
                          ) : (
                            <span style={{ opacity: 0.2 }}>·</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

