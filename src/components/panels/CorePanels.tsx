import React from 'react';
import type { DockPanelId } from '../../core/types';
import { ConsolePanel } from './ConsolePanel';
import { GameViewPanel } from './GameViewPanel';
import { HierarchyPanel } from './HierarchyPanel';
import { InspectorPanel } from './InspectorPanel';
import { ProjectBrowserPanel } from './ProjectBrowserPanel';
import { SceneViewportPanel } from './SceneViewportPanel';
import { ScriptEditorPanel } from './ScriptEditorPanel';

export function renderPanelContent(panelId: DockPanelId): React.ReactNode {
  switch (panelId) {
    case 'scene':
      return <SceneViewportPanel />;
    case 'game':
      return <GameViewPanel />;
    case 'hierarchy':
      return <HierarchyPanel />;
    case 'inspector':
      return <InspectorPanel />;
    case 'project':
      return <ProjectBrowserPanel />;
    case 'console':
      return <ConsolePanel />;
    case 'scripts':
      return <ScriptEditorPanel />;
  }
}
