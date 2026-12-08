import React, { useState } from 'react';
import { Box, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { isTauriRuntime, ProjectFS } from '../core/projectFs';
import type { ProjectTemplateId } from '../core/types';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';

const TEMPLATES: ProjectTemplateId[] = ['zombie-fps', 'empty-3d', 'first-person', 'physics-sandbox'];

export const ProjectHub: React.FC = () => {
  const hubOpen = useEditorStore((s) => s.hubOpen);
  const activeProject = useEditorStore((s) => s.activeProject);
  const recentProjects = useEditorStore((s) => s.recentProjects);
  const settings = useEditorStore((s) => s.settings);
  const engineVersion = useEditorStore((s) => s.engineVersion);

  const setHubOpen = useEditorStore((s) => s.setHubOpen);
  const createProject = useEditorStore((s) => s.createProject);
  const openProject = useEditorStore((s) => s.openProject);
  const removeRecentProject = useEditorStore((s) => s.removeRecentProject);
  const log = useEditorStore((s) => s.log);

  const [projectName, setProjectName] = useState('ZombieShooterFPS');
  const [location, setLocation] = useState(
    isTauriRuntime() ? 'E:\\PRJCT\\~experiments\\luBench\\ZombieShooterProject' : 'virtual://zombie-shooter-fps'
  );
  const [template, setTemplate] = useState<ProjectTemplateId>('zombie-fps');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!hubOpen) return null;

  const t = getTranslations(settings.language);
  const nativeFs = isTauriRuntime();

  const handleBrowse = async () => {
    try {
      const picked = await ProjectFS.pickFolder('Select Parent Directory for New Lunity Project');
      if (picked) {
        const cleanName = projectName.trim() || 'MyLuminaGame';
        const sep = picked.includes('\\') ? '\\' : '/';
        setLocation(`${picked.replace(/[\\/]+$/, '')}${sep}${cleanName}`);
      }
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleOpenExisting = async () => {
    setErrorMsg(null);
    if (!nativeFs) {
      setErrorMsg(t.hub.virtualHint);
      return;
    }
    try {
      const picked = await ProjectFS.pickFolder('Open Existing Lunity Project Folder');
      if (picked) {
        setBusy(true);
        await openProject(picked);
      }
    } catch (err) {
      setErrorMsg(String(err));
      log('error', String(err), 'Lunity.Hub');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const cleanName = projectName.trim() || 'MyLuminaGame';
      const targetPath = nativeFs
        ? location.trim()
        : `virtual://${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
      await createProject(targetPath, cleanName, template);
    } catch (err) {
      setErrorMsg(String(err));
      log('error', String(err), 'Lunity.Hub');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRecent = async (rootPath: string) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await openProject(rootPath);
    } catch (err) {
      setErrorMsg(String(err));
      log('error', String(err), 'Lunity.Hub');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="hub-modal">
        <div className="hub-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-pill" style={{ marginRight: 0 }}>
              <Box size={16} />
              <span>Lunity</span>
              <span className="brand-version">v0.21</span>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{t.hub.title}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{t.hub.subtitle}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="chip accent">LuminaEngine v{engineVersion}</span>
            <button className="icon-btn" onClick={handleOpenExisting} disabled={busy}>
              <FolderOpen size={13} />
              <span>{t.hub.openExisting}</span>
            </button>
            {activeProject && (
              <button className="icon-btn" onClick={() => setHubOpen(false)}>
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="hub-body">
          <div className="hub-col">
            <h4 style={{ margin: '0 0 12px', fontSize: 12, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              {t.hub.recentProjects}
            </h4>

            <div
              className="recent-card"
              style={{
                borderColor: 'var(--accent)',
                background: 'rgba(79, 140, 255, 0.08)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🔫 Zombie FPS — Pistol vs Zombies</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Main Camera + 3D Pistol Rig + 5 Zombies + Scripts + Prefab
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                  <span className="chip accent">Playable in Editor</span>
                  <span className="chip">zombie-fps</span>
                </div>
              </div>
              <button
                className="icon-btn primary"
                disabled={busy}
                onClick={async () => {
                  setErrorMsg(null);
                  setBusy(true);
                  try {
                    const targetPath = nativeFs
                      ? 'E:\\PRJCT\\~experiments\\luBench\\ZombieShooterProject'
                      : `virtual://zombie-fps-${Date.now().toString(36)}`;
                    if (nativeFs) {
                      try {
                        await openProject(targetPath);
                        return;
                      } catch {
                        // Fall back to creating if not yet on disk
                      }
                    }
                    await createProject(targetPath, 'ZombieShooterFPS', 'zombie-fps');
                  } catch (err) {
                    setErrorMsg(String(err));
                    log('error', String(err), 'Lunity.Hub');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t.hub.open}
              </button>
            </div>

            {recentProjects.length === 0 ? (
              <div
                style={{
                  padding: 18,
                  borderRadius: 6,
                  border: '1px dashed var(--border)',
                  color: 'var(--text-muted)',
                  lineHeight: 1.5,
                }}
              >
                {t.hub.noRecent}
              </div>
            ) : (
              recentProjects.map((rec) => (
                <div className="recent-card" key={rec.id}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{rec.name}</div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        fontFamily: 'var(--font-mono)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 260,
                      }}
                      title={rec.rootPath}
                    >
                      {rec.rootPath}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <span className="chip">{rec.template}</span>
                      <span className="chip">LE v{rec.engineVersion}</span>
                      <span className="chip">{rec.storageMode}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="icon-btn primary"
                      disabled={busy}
                      onClick={() => void handleOpenRecent(rec.rootPath)}
                    >
                      {t.hub.open}
                    </button>
                    <button
                      className="icon-btn"
                      title={t.hub.remove}
                      onClick={() => removeRecentProject(rec.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}

            {!nativeFs && (
              <div
                style={{
                  marginTop: 14,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-active-text)',
                  fontSize: 11,
                  lineHeight: 1.45,
                }}
              >
                {t.hub.virtualHint}
              </div>
            )}
          </div>

          <form className="hub-col" onSubmit={handleCreate}>
            <h4 style={{ margin: '0 0 12px', fontSize: 12, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              {t.hub.createNew}
            </h4>

            <div className="form-group">
              <label className="form-label">{t.hub.projectName}</label>
              <input
                className="field-input"
                style={{ height: 30, fontFamily: 'var(--font-ui)', fontSize: 12 }}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                required
              />
            </div>

            {nativeFs && (
              <div className="form-group">
                <label className="form-label">{t.hub.location}</label>
                <div className="form-row">
                  <input
                    className="field-input"
                    style={{ height: 30 }}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                  <button type="button" className="icon-btn" style={{ height: 30 }} onClick={handleBrowse}>
                    {t.hub.browse}
                  </button>
                </div>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">{t.hub.template}</label>
              {TEMPLATES.map((tpl) => {
                const info = t.hub.templates[tpl];
                return (
                  <button
                    key={tpl}
                    type="button"
                    className={`template-card ${template === tpl ? 'selected' : ''}`}
                    onClick={() => setTemplate(tpl)}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12 }}>{info.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      {info.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div
                style={{
                  marginBottom: 10,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'rgba(255, 92, 114, 0.14)',
                  color: 'var(--accent-danger)',
                  fontSize: 11,
                }}
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="icon-btn primary"
              style={{ width: '100%', height: 34, fontSize: 12, fontWeight: 600 }}
              disabled={busy}
            >
              <Plus size={14} />
              <span>{t.hub.createAndOpen}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
