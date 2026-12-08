import React, { useState } from 'react';
import { CheckCircle2, Download, Globe, Laptop, Package, Smartphone, X } from 'lucide-react';
import {
  buildProjectBundle,
  createDefaultBuildConfig,
  type BuildConfig,
  type BuildProfile,
  type BuildTargetId,
} from '../core/buildPipeline';
import { useEditorStore } from '../store/useEditorStore';

export const BuildSettingsModal: React.FC = () => {
  const open = useEditorStore((s) => s.buildModalOpen);
  const activeProject = useEditorStore((s) => s.activeProject);
  const scene = useEditorStore((s) => s.scene);
  const gameUiCanvas = useEditorStore((s) => s.gameUiCanvas);
  const compiledScripts = useEditorStore((s) => s.compiledScripts);

  const setBuildModalOpen = useEditorStore((s) => s.setBuildModalOpen);
  const exportBuildToProject = useEditorStore((s) => s.exportBuildToProject);
  const log = useEditorStore((s) => s.log);

  const [config, setConfig] = useState<BuildConfig>(() =>
    createDefaultBuildConfig(activeProject?.name ?? 'LunityGame')
  );
  const [lastResult, setLastResult] = useState<{ outputDir: string; files: number; kb: number } | null>(
    null
  );

  if (!open) return null;

  const targets: Array<{ id: BuildTargetId; label: string; desc: string; icon: React.ReactNode }> = [
    {
      id: 'web-html5',
      label: 'Web HTML5',
      desc: 'Autonomous playable index.html bundle with Three.js & LuminaEngine scene.',
      icon: <Globe size={15} />,
    },
    {
      id: 'web-pwa',
      label: 'Web PWA',
      desc: 'Installable Progressive Web App with manifest.webmanifest.',
      icon: <Package size={15} />,
    },
    {
      id: 'desktop-tauri',
      label: 'Desktop (Win/Linux/macOS)',
      desc: 'Tauri v2 wrapper config (.exe / .AppImage / .dmg) + web dist.',
      icon: <Laptop size={15} />,
    },
    {
      id: 'mobile-pwa',
      label: 'Mobile (TouchControls)',
      desc: 'Landscape mobile build with TouchControls overlay enabled automatically.',
      icon: <Smartphone size={15} />,
    },
  ];

  const handleBuildToProject = async () => {
    const bundle = buildProjectBundle(config, scene, gameUiCanvas, compiledScripts);
    await exportBuildToProject(bundle);
    setLastResult({
      outputDir: bundle.outputDir,
      files: bundle.files.length,
      kb: Math.round((bundle.totalBytes / 1024) * 10) / 10,
    });
  };

  const handleDownloadHtml = () => {
    const bundle = buildProjectBundle(config, scene, gameUiCanvas, compiledScripts);
    const htmlFile = bundle.files.find((f) => f.name === 'index.html');
    if (!htmlFile) return;
    const blob = new Blob([htmlFile.content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.appTitle.replace(/\s+/g, '_')}_${config.target}.html`;
    a.click();
    URL.revokeObjectURL(url);
    log('info', `Downloaded standalone playable build (${a.download})`, 'Lunity.Build');
  };

  return (
    <div className="modal-backdrop" onClick={() => setBuildModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(740px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={16} style={{ color: 'var(--accent)' }} />
            <strong>Build Pipeline &amp; Game Export Settings</strong>
          </div>
          <button className="icon-btn" onClick={() => setBuildModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16, maxHeight: '78vh', overflow: 'auto' }}>
          <div className="inspector-section">
            <div className="inspector-section-title">Target Platform</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {targets.map((tg) => (
                <button
                  key={tg.id}
                  className={`template-card ${config.target === tg.id ? 'selected' : ''}`}
                  style={{ marginBottom: 0 }}
                  onClick={() =>
                    setConfig({
                      ...config,
                      target: tg.id,
                      includeTouchControls: tg.id === 'mobile-pwa' ? true : config.includeTouchControls,
                    })
                  }
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                    {tg.icon}
                    <span>{tg.label}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tg.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-section-title">Application Metadata &amp; Profile</div>
            <div className="inspector-grid-2">
              <div className="form-group">
                <label className="form-label">Game Title</label>
                <input
                  className="field-input"
                  value={config.appTitle}
                  onChange={(e) => setConfig({ ...config, appTitle: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Version</label>
                <input
                  className="field-input"
                  value={config.appVersion}
                  onChange={(e) => setConfig({ ...config, appVersion: e.target.value })}
                />
              </div>
            </div>

            <div className="prop-row">
              <span>Build Profile</span>
              <select
                className="select-compact"
                value={config.profile}
                onChange={(e) => setConfig({ ...config, profile: e.target.value as BuildProfile })}
              >
                <option value="development">Development (Debug Overlay + Logs)</option>
                <option value="release">Release (Optimized Production)</option>
              </select>
            </div>
            <label className="prop-row" style={{ cursor: 'pointer' }}>
              <span>Bundle Mobile TouchControls Overlay</span>
              <input
                type="checkbox"
                checked={config.includeTouchControls}
                onChange={(e) => setConfig({ ...config, includeTouchControls: e.target.checked })}
              />
            </label>
            <label className="prop-row" style={{ cursor: 'pointer' }}>
              <span>Include Runtime Debug FPS Overlay</span>
              <input
                type="checkbox"
                checked={config.includeDebugOverlay}
                onChange={(e) => setConfig({ ...config, includeDebugOverlay: e.target.checked })}
              />
            </label>
          </div>

          {lastResult && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 6,
                background: 'rgba(61, 220, 151, 0.14)',
                border: '1px solid var(--accent-green)',
                color: 'var(--accent-green)',
                marginBottom: 12,
              }}
            >
              <CheckCircle2 size={14} />
              <span>
                Build succeeded → <code>{lastResult.outputDir}</code> ({lastResult.files} files,{' '}
                {lastResult.kb} KB)
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="icon-btn" style={{ height: 32 }} onClick={handleDownloadHtml}>
              <Download size={13} />
              <span>Download Playable HTML</span>
            </button>
            <button
              className="icon-btn primary"
              style={{ height: 32, fontWeight: 600 }}
              disabled={!activeProject}
              onClick={() => void handleBuildToProject()}
            >
              <Package size={13} />
              <span>Build to Project (Builds/)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
