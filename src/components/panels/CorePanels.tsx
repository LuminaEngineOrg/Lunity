import React from 'react';
import {
  Box,
  Camera,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  Gamepad2,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { DockPanelId, SceneNodeData } from '../../core/types';
import { useEditorStore } from '../../store/useEditorStore';
import { getTranslations } from '../../utils/i18n';

const ScenePreviewPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const engineVersion = useEditorStore((s) => s.engineVersion);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);

  return (
    <div className="viewport-stage">
      <div className="viewport-grid-bg" />
      <div className="viewport-card">
        <h3>Scene Viewport · {scene.name}</h3>
        <p>
          Lunity Stage 0 (v0.1) IDE Shell is active with{' '}
          <strong>@lumina-engine/core v{engineVersion}</strong> attached. Full interactive 3D
          Scene Viewport, Unity Fly/Orbit camera, Transform Gizmos &amp; Snapping arrive in Stage 1
          (v0.2).
        </p>
        <div className="badge-row" style={{ marginBottom: 12 }}>
          <span className="chip accent">Objects: {scene.nodes.length}</span>
          <span className="chip">Selected: {selectedNodeIds.length}</span>
          <span className="chip">Env: {scene.environment.preset}</span>
        </div>
        <div className="badge-row">
          <button className="icon-btn primary" onClick={() => createSceneNode('box')}>
            <Plus size={12} />
            <span>Add Cube</span>
          </button>
          <button className="icon-btn" onClick={() => createSceneNode('sphere')}>
            <Plus size={12} />
            <span>Add Sphere</span>
          </button>
        </div>
      </div>
    </div>
  );
};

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

const HierarchyPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const selectNode = useEditorStore((s) => s.selectNode);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);
  const deleteSelectedNodes = useEditorStore((s) => s.deleteSelectedNodes);

  const iconForNode = (node: SceneNodeData) => {
    if (node.camera) return <Camera size={13} style={{ color: 'var(--accent)' }} />;
    if (node.light) return <Sun size={13} style={{ color: 'var(--accent-warn)' }} />;
    return <Box size={13} style={{ color: 'var(--accent-green)' }} />;
  };

  return (
    <>
      <div className="panel-toolbar">
        <span style={{ fontWeight: 600 }}>{scene.name}.luscene</span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="icon-btn" title="Add Cube" onClick={() => createSceneNode('box')}>
            <Plus size={12} />
          </button>
          <button
            className="icon-btn"
            title="Delete Selected"
            disabled={selectedNodeIds.length === 0}
            onClick={deleteSelectedNodes}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      <div className="panel-content">
        {scene.nodes.map((node) => {
          const selected = selectedNodeIds.includes(node.id);
          return (
            <div
              key={node.id}
              className={`tree-row ${selected ? 'selected' : ''}`}
              onClick={(e) => selectNode(node.id, e.ctrlKey || e.metaKey)}
            >
              <div className="tree-row-main">
                {iconForNode(node)}
                <span>{node.name}</span>
              </div>
              <span className="tree-tag">{node.tag}</span>
            </div>
          );
        })}
      </div>
    </>
  );
};

const InspectorPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const renameNode = useEditorStore((s) => s.renameNode);
  const updateNodeTransform = useEditorStore((s) => s.updateNodeTransform);
  const addComponentToSelected = useEditorStore((s) => s.addComponentToSelected);

  const selected = scene.nodes.find((n) => n.id === selectedNodeIds[0]) ?? null;

  if (!selected) {
    return (
      <div className="panel-content" style={{ color: 'var(--text-muted)' }}>
        Select a GameObject in Hierarchy to inspect its Transform and Components.
      </div>
    );
  }

  const editVec3 = (
    axis: 'position' | 'rotation' | 'scale',
    index: 0 | 1 | 2,
    raw: string
  ) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const next: [number, number, number] = [...selected.transform[axis]];
    next[index] = num;
    updateNodeTransform(selected.id, axis, next);
  };

  return (
    <div className="panel-content">
      <div className="inspector-section">
        <div className="inspector-section-title">
          <span>GameObject</span>
          <span className="tree-tag">{selected.tag}</span>
        </div>
        <input
          className="field-input"
          style={{ height: 28, fontFamily: 'var(--font-ui)', fontSize: 12 }}
          value={selected.name}
          onChange={(e) => renameNode(selected.id, e.target.value)}
        />
      </div>

      <div className="inspector-section">
        <div className="inspector-section-title">
          <span>Transform</span>
        </div>
        {(['position', 'rotation', 'scale'] as const).map((axis) => (
          <div className="vec3-row" key={axis}>
            <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>
              {axis}
            </span>
            {([0, 1, 2] as const).map((i) => (
              <input
                key={i}
                type="number"
                step={axis === 'rotation' ? 1 : 0.1}
                className="field-input"
                value={selected.transform[axis][i]}
                onChange={(e) => editVec3(axis, i, e.target.value)}
              />
            ))}
          </div>
        ))}
      </div>

      {selected.components.map((comp) => (
        <div className="inspector-section" key={comp.id}>
          <div className="inspector-section-title">
            <span>{comp.type}</span>
            <span className="chip">{comp.enabled ? 'ON' : 'OFF'}</span>
          </div>
          <pre
            style={{
              margin: 0,
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-muted)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {JSON.stringify(comp.props, null, 2)}
          </pre>
        </div>
      ))}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="icon-btn" onClick={() => addComponentToSelected('BoxCollider')}>
          + BoxCollider
        </button>
        <button className="icon-btn" onClick={() => addComponentToSelected('RigidBody')}>
          + RigidBody
        </button>
      </div>
    </div>
  );
};

const ProjectBrowserPanel: React.FC = () => {
  const entries = useEditorStore((s) => s.projectEntries);
  const activeProject = useEditorStore((s) => s.activeProject);
  const refreshProjectTree = useEditorStore((s) => s.refreshProjectTree);

  const iconForEntry = (isDir: boolean, ext: string) => {
    if (isDir) return <Folder size={22} style={{ color: 'var(--accent-warn)' }} />;
    if (ext === 'ts' || ext === 'js') return <FileCode2 size={22} style={{ color: 'var(--accent)' }} />;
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
            <div className="asset-card" key={entry.relPath} title={entry.relPath}>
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
      return <ScenePreviewPanel />;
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
