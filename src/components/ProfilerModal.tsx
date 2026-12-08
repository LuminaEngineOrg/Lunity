import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Layers, Plus, Sparkles, X } from 'lucide-react';
import { analyzeSceneRenderBudget } from '../core/profilerAndOptimizer';
import { useEditorStore } from '../store/useEditorStore';

export const ProfilerModal: React.FC = () => {
  const open = useEditorStore((s) => s.profilerModalOpen);
  const scene = useEditorStore((s) => s.scene);
  const projectEntries = useEditorStore((s) => s.projectEntries);
  const activeScenePath = useEditorStore((s) => s.activeScenePath);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setProfilerModalOpen = useEditorStore((s) => s.setProfilerModalOpen);
  const loadSceneFile = useEditorStore((s) => s.loadSceneFile);
  const createNewSceneFile = useEditorStore((s) => s.createNewSceneFile);
  const markEnvironmentStaticBatched = useEditorStore((s) => s.markEnvironmentStaticBatched);

  const [previewDist, setPreviewDist] = useState(18);
  const [samples, setSamples] = useState<number[]>(() =>
    Array.from({ length: 48 }, () => 16.6)
  );
  const [newSceneName, setNewSceneName] = useState('Level02');

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dtMs = Math.min(50, Math.max(1, now - last));
      last = now;
      setSamples((prev) => [...prev.slice(-47), Math.round(dtMs * 10) / 10]);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const report = useMemo(
    () => analyzeSceneRenderBudget(scene.nodes, previewDist),
    [scene.nodes, previewDist]
  );

  const sceneFiles = useMemo(
    () => projectEntries.filter((e) => !e.isDir && e.extension === 'luscene'),
    [projectEntries]
  );

  if (!open) return null;

  const avgMs = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
  const estFps = Math.round(1000 / Math.max(1, avgMs));

  return (
    <div className="modal-backdrop" onClick={() => setProfilerModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(820px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={16} style={{ color: 'var(--accent-green)' }} />
            <strong>Performance Profiler, Render Optimizer &amp; Multi-Scene Manager</strong>
          </div>
          <button className="icon-btn" onClick={() => setProfilerModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16, maxHeight: '78vh', overflow: 'auto' }}>
          {/* Live CPU Frame Time Graph */}
          <div className="inspector-section">
            <div className="inspector-section-title">
              <span>Live Frame Time Profiler ({estFps} FPS · avg {avgMs.toFixed(1)} ms)</span>
              <span className="chip accent">Target 60 FPS (16.6ms)</span>
            </div>
            <svg
              width="100%"
              height="90"
              viewBox="0 0 480 90"
              style={{ background: 'var(--bg-root)', borderRadius: 6, border: '1px solid var(--border)' }}
            >
              {/* 16.6ms target line */}
              <line x1="0" y1="55" x2="480" y2="55" stroke="#3ddc97" strokeDasharray="4 4" strokeOpacity="0.6" />
              <polyline
                fill="none"
                stroke="#4f8cff"
                strokeWidth="2"
                points={samples
                  .map((ms, idx) => {
                    const x = (idx / 47) * 480;
                    const y = Math.max(4, Math.min(86, 86 - (ms / 35) * 80));
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            </svg>
          </div>

          {/* Render Optimization Analyzer (InstanceBatcher + LODComponent + CullHintComponent) */}
          <div className="inspector-section">
            <div className="inspector-section-title">
              <span>Render Optimizer (InstanceBatcher · LODComponent · CullHint)</span>
              <button className="icon-btn primary" onClick={markEnvironmentStaticBatched}>
                <Sparkles size={11} />
                <span>Auto-Batch Static Props</span>
              </button>
            </div>

            <div className="prop-row">
              <span>LOD / Culling Preview Distance ({previewDist}m)</span>
              <input
                type="range"
                min={0}
                max={200}
                value={previewDist}
                onChange={(e) => setPreviewDist(Number(e.target.value))}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, margin: '8px 0' }}>
              <div className="recent-card" style={{ flexDirection: 'column', alignItems: 'flex-start', marginBottom: 0 }}>
                <span className="tree-tag">Draw Calls</span>
                <strong>{report.batchedDrawCalls} (saved {report.savedDrawCalls})</strong>
              </div>
              <div className="recent-card" style={{ flexDirection: 'column', alignItems: 'flex-start', marginBottom: 0 }}>
                <span className="tree-tag">Triangles</span>
                <strong>{report.estimatedTriangles.toLocaleString()}</strong>
              </div>
              <div className="recent-card" style={{ flexDirection: 'column', alignItems: 'flex-start', marginBottom: 0 }}>
                <span className="tree-tag">Culled @ {previewDist}m</span>
                <strong>{report.culledAtDistance}</strong>
              </div>
              <div className="recent-card" style={{ flexDirection: 'column', alignItems: 'flex-start', marginBottom: 0 }}>
                <span className="tree-tag">Physics Bodies</span>
                <strong>{report.physicsBodies}</strong>
              </div>
            </div>

            {report.recommendations.map((rec, i) => (
              <div key={i} style={{ fontSize: 11, color: 'var(--accent-active-text)', marginTop: 4 }}>
                • {rec}
              </div>
            ))}
          </div>

          {/* Multi-Scene Manager */}
          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Layers size={12} />
                Multi-Scene Manager (SceneManager)
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <input
                  className="field-input"
                  style={{ width: 130 }}
                  value={newSceneName}
                  onChange={(e) => setNewSceneName(e.target.value)}
                />
                <button
                  className="icon-btn primary"
                  disabled={!activeProject}
                  onClick={() => void createNewSceneFile(newSceneName)}
                >
                  <Plus size={11} />
                  <span>New Scene</span>
                </button>
              </div>
            </div>

            {sceneFiles.map((sf, idx) => (
              <div className="prop-row" key={sf.relPath}>
                <span>
                  <strong>#{idx}</strong> {sf.relPath}{' '}
                  {sf.relPath === activeScenePath && <span className="chip accent">Active</span>}
                </span>
                <button
                  className="icon-btn"
                  disabled={sf.relPath === activeScenePath}
                  onClick={() => {
                    void loadSceneFile(sf.relPath);
                    setProfilerModalOpen(false);
                  }}
                >
                  Load Scene
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
