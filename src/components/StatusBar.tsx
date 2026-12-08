import React from 'react';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';

export const StatusBar: React.FC = () => {
  const settings = useEditorStore((s) => s.settings);
  const engineVersion = useEditorStore((s) => s.engineVersion);
  const activeProject = useEditorStore((s) => s.activeProject);
  const activeScenePath = useEditorStore((s) => s.activeScenePath);
  const sceneDirty = useEditorStore((s) => s.sceneDirty);
  const history = useEditorStore((s) => s.history);
  const layoutPreset = useEditorStore((s) => s.layoutPreset);
  const logs = useEditorStore((s) => s.logs);
  const liveLinkStatus = useEditorStore((s) => s.liveLinkStatus);
  const setLiveLinkModalOpen = useEditorStore((s) => s.setLiveLinkModalOpen);

  const t = getTranslations(settings.language);
  const lastLog = logs[logs.length - 1];

  return (
    <footer className="statusbar">
      <div className="status-group">
        <span>
          <span className="status-dot" style={{ marginRight: 6 }} />
          {t.status.engine} v{engineVersion}
        </span>
        <span>
          {t.status.scene}: <strong>{activeScenePath}</strong>{' '}
          ({sceneDirty ? t.status.unsaved : t.status.saved})
        </span>
        {activeProject && <span>Project: {activeProject.name}</span>}
      </div>

      <div className="status-group">
        {lastLog && (
          <span
            style={{
              maxWidth: 340,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={lastLog.message}
          >
            {lastLog.message}
          </span>
        )}
        <span>
          {history.undoLabel ? `Undo: ${history.undoLabel}` : t.status.nothingToUndo}
        </span>
        <span>
          {t.status.layout}: {t.presets[layoutPreset]}
        </span>
        <span
          style={{ cursor: 'pointer' }}
          onClick={() => setLiveLinkModalOpen(true)}
          title="Click to configure LuBench Live Link"
        >
          <span
            className={`status-dot ${liveLinkStatus === 'connected' ? '' : 'warn'}`}
            style={{ marginRight: 5 }}
          />
          Live Link: {liveLinkStatus}
        </span>
      </div>
    </footer>
  );
};
