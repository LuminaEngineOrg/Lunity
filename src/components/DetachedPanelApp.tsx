import React, { useEffect } from 'react';
import { ArrowDownLeft } from 'lucide-react';
import type { DockPanelId } from '../core/types';
import {
  broadcastRedockPanel,
  closeDetachedWindow,
  focusMainWindow,
  initWindowSync,
  type SyncStoreLike,
} from '../core/windowSync';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';
import { PANEL_ICONS } from './DockWorkspace';
import { renderPanelContent } from './panels/CorePanels';

interface DetachedPanelAppProps {
  panelId: DockPanelId;
}

export const DetachedPanelApp: React.FC<DetachedPanelAppProps> = ({ panelId }) => {
  const theme = useEditorStore((s) => s.settings.theme);
  const language = useEditorStore((s) => s.settings.language);
  const activeProject = useEditorStore((s) => s.activeProject);

  const t = getTranslations(language);
  const panelTitle = t.panels[panelId];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.title = `Lunity — ${panelTitle}`;
  }, [panelTitle]);

  useEffect(() => {
    return initWindowSync(useEditorStore as unknown as SyncStoreLike, 'detached', panelId);
  }, [panelId]);

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (!inEditable) e.preventDefault();
    };
    window.addEventListener('contextmenu', onContext);
    return () => window.removeEventListener('contextmenu', onContext);
  }, []);

  const handleDockBack = async () => {
    broadcastRedockPanel(panelId);
    await focusMainWindow();
    await closeDetachedWindow(panelId);
    try {
      window.close();
    } catch {
      // Ignore close error
    }
  };

  return (
    <div className="detached-window-shell">
      <header className="detached-window-bar">
        <div className="floating-panel-title">
          {PANEL_ICONS[panelId]}
          <span>{panelTitle}</span>
          {activeProject && (
            <span className="tree-tag" style={{ marginLeft: 4 }}>
              {activeProject.name}
            </span>
          )}
        </div>

        <button
          className="icon-btn"
          onClick={() => void handleDockBack()}
          title={
            language === 'ru'
              ? 'Вернуть панель обратно в основное окно'
              : 'Dock panel back into main window'
          }
        >
          <ArrowDownLeft size={12} />
          <span>{language === 'ru' ? 'Вернуть в окно' : 'Dock to Main'}</span>
        </button>
      </header>

      <div className="detached-window-body">{renderPanelContent(panelId)}</div>
    </div>
  );
};

export default DetachedPanelApp;
