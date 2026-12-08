import React from 'react';
import {
  FileCode2,
  FileJson,
  FileText,
  Folder,
  Gamepad2,
  RefreshCw,
} from 'lucide-react';
import type { DockPanelId } from '../../core/types';
import { useEditorStore } from '../../store/useEditorStore';
import { getTranslations } from '../../utils/i18n';
import { HierarchyPanel } from './HierarchyPanel';
import { InspectorPanel } from './InspectorPanel';
import { SceneViewportPanel } from './SceneViewportPanel';

const GamePreviewPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const mainCam = scene.nodes.find((n) => n.camera?.isMain) ?? scene.nodes.find((n) => n.camera);

  return (
    <div className="viewport-stage">
      <div className="viewport-card">
        <Gamepad2 size={24} style={{ color: 'var(--accent)', marginBottom: 8 }} />
        <h3>Game View</h3>
        <p>
          Active Camera: <strong>{mainCam ? mainCam.name : 'None'}</strong>. Play / Pause / Step
          runtime isolation and live stats overlay will be enabled in Stage 5 (v0.6).
        </p>
        <div className="badge-row">
          <span className="chip">16:9 Free Aspect</span>
          <span className="chip">LuminaEngine Runtime Ready</span>
        </div>
      </div>
    </div>
  );
};

const ProjectBrowserPanel: React.FC = () => {
  const entries = useEditorStore((s) => s.projectEntries);
  const activeProject = useEditorStore((s) => s.activeProject);
  const refreshProjectTree = useEditorStore((s) => s.refreshProjectTree);
  const loadSceneFile = useEditorStore((s) => s.loadSceneFile);

  const iconForEntry = (isDir: boolean, ext: string) => {
    if (isDir) return <Folder size={22} style={{ color: 'var(--accent-warn)' }} />;
    if (ext === 'ts' || ext === 'js')
      return <FileCode2 size={22} style={{ color: 'var(--accent)' }} />;
    if (ext === 'json' || ext === 'luscene')
      return <FileJson size={22} style={{ color: 'var(--accent-green)' }} />;
    return <FileText size={22} style={{ color: 'var(--text-muted)' }} />;
  };

  return (
    <>
      <div className="panel-toolbar">
        <span>
          {activeProject ? `${activeProject.name} (${entries.length} entries)` : 'No project open'}
        </span>
        <button
          className="icon-btn"
          disabled={!activeProject}
          onClick={() => void refreshProjectTree()}
        >
          <RefreshCw size={12} />
        </button>
      </div>
      <div className="panel-content">
        <div className="asset-grid">
          {entries.map((entry) => (
            <div
              className="asset-card"
              key={entry.relPath}
              title={entry.relPath}
              onDoubleClick={() => {
                if (!entry.isDir && entry.extension === 'luscene') {
                  void loadSceneFile(entry.relPath);
                }
              }}
            >
              {iconForEntry(entry.isDir, entry.extension)}
              <div className="asset-card-name">{entry.relPath}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

const ConsolePanel: React.FC = () => {
  const logs = useEditorStore((s) => s.logs);
  const settings = useEditorStore((s) => s.settings);
  const clearLogs = useEditorStore((s) => s.clearLogs);
  const t = getTranslations(settings.language);

  return (
    <>
      <div className="panel-toolbar">
        <span>Console ({logs.length})</span>
        <button className="icon-btn" onClick={clearLogs}>
          {t.actions.clearConsole}
        </button>
      </div>
      <div className="panel-content" style={{ padding: 0 }}>
        {logs.map((entry) => (
          <div className={`console-row ${entry.level}`} key={entry.id}>
            <span>
              <strong>[{entry.source}]</strong> {entry.message}
            </span>
            <span style={{ opacity: 0.6, flexShrink: 0 }}>
              {entry.count > 1 ? `×${entry.count} · ` : ''}
              {new Date(entry.timestamp).toLocaleTimeString()}
            </span>
          </div>
        ))}
      </div>
    </>
  );
};

export function renderPanelContent(panelId: DockPanelId): React.ReactNode {
  switch (panelId) {
    case 'scene':
      return <SceneViewportPanel />;
    case 'game':
      return <GamePreviewPanel />;
    case 'hierarchy':
      return <HierarchyPanel />;
    case 'inspector':
      return <InspectorPanel />;
    case 'project':
      return <ProjectBrowserPanel />;
    case 'console':
      return <ConsolePanel />;
  }
}
