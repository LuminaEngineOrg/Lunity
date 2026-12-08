import React, { useRef, useState } from 'react';
import {
  Box,
  Code2,
  FolderTree,
  Gamepad2,
  ListTree,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import type { DockDropZone, DockNode, DockPanelId, DockTabGroupNode } from '../core/types';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';
import { renderPanelContent } from './panels/CorePanels';

const PANEL_ICONS: Record<DockPanelId, React.ReactNode> = {
  scene: <Box size={12} />,
  game: <Gamepad2 size={12} />,
  hierarchy: <ListTree size={12} />,
  inspector: <SlidersHorizontal size={12} />,
  project: <FolderTree size={12} />,
  console: <Terminal size={12} />,
  scripts: <Code2 size={12} />,
};

interface DockGroupViewProps {
  group: DockTabGroupNode;
  draggingPanel: DockPanelId | null;
  onStartDrag: (panel: DockPanelId) => void;
  onEndDrag: () => void;
}

const DockGroupView: React.FC<DockGroupViewProps> = ({
  group,
  draggingPanel,
  onStartDrag,
  onEndDrag,
}) => {
  const [hoverZone, setHoverZone] = useState<DockDropZone | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);

  const settings = useEditorStore((s) => s.settings);
  const focusedPanel = useEditorStore((s) => s.focusedPanel);
  const maximizedPanel = useEditorStore((s) => s.maximizedPanel);
  const selectDockTab = useEditorStore((s) => s.selectDockTab);
  const closeDockTab = useEditorStore((s) => s.closeDockTab);
  const moveDockTab = useEditorStore((s) => s.moveDockTab);
  const setFocusedPanel = useEditorStore((s) => s.setFocusedPanel);
  const toggleMaximizePanel = useEditorStore((s) => s.toggleMaximizePanel);

  const t = getTranslations(settings.language);
  const isFocused = group.tabs.includes(focusedPanel);
  const isMaximized = maximizedPanel === group.activeTab;

  const computeDropZone = (e: React.DragEvent): DockDropZone => {
    const rect = groupRef.current?.getBoundingClientRect();
    if (!rect) return 'center';
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (rx < 0.24) return 'left';
    if (rx > 0.76) return 'right';
    if (ry < 0.28) return 'top';
    if (ry > 0.76) return 'bottom';
    return 'center';
  };

  return (
    <div
      ref={groupRef}
      className={`dock-group ${isFocused ? 'focused' : ''}`}
      onMouseDown={() => setFocusedPanel(group.activeTab)}
      onDragOver={(e) => {
        if (!draggingPanel) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setHoverZone(computeDropZone(e));
      }}
      onDragLeave={(e) => {
        if (groupRef.current && !groupRef.current.contains(e.relatedTarget as Node)) {
          setHoverZone(null);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        const panel = (e.dataTransfer.getData('text/lunity-panel') ||
          draggingPanel) as DockPanelId | '';
        const zone = hoverZone ?? computeDropZone(e);
        setHoverZone(null);
        onEndDrag();
        if (panel) {
          moveDockTab(panel, group.id, zone);
        }
      }}
    >
      <div className="dock-tabbar">
        <div className="dock-tabs">
          {group.tabs.map((panelId) => {
            const active = panelId === group.activeTab;
            return (
              <div
                key={panelId}
                className={`dock-tab ${active ? 'active' : ''}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/lunity-panel', panelId);
                  e.dataTransfer.effectAllowed = 'move';
                  onStartDrag(panelId);
                }}
                onDragEnd={() => {
                  setHoverZone(null);
                  onEndDrag();
                }}
                onClick={() => selectDockTab(group.id, panelId)}
                onDoubleClick={() => toggleMaximizePanel(panelId)}
              >
                {PANEL_ICONS[panelId]}
                <span>{t.panels[panelId]}</span>
                <button
                  className="dock-tab-close"
                  title={t.actions.closeTab}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeDockTab(panelId);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="dock-tab-actions">
          <button
            className="dock-action-btn"
            title={isMaximized ? t.actions.restorePanel : t.actions.maximizePanel}
            onClick={() => toggleMaximizePanel(group.activeTab)}
          >
            {isMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>

      <div className="dock-body">{renderPanelContent(group.activeTab)}</div>

      {draggingPanel && hoverZone && (
        <div className="dock-drop-overlay">
          <div className={`dock-drop-highlight ${hoverZone}`} />
        </div>
      )}
    </div>
  );
};

interface DockNodeViewProps {
  node: DockNode;
  draggingPanel: DockPanelId | null;
  onStartDrag: (panel: DockPanelId) => void;
  onEndDrag: () => void;
}

const DockNodeView: React.FC<DockNodeViewProps> = ({
  node,
  draggingPanel,
  onStartDrag,
  onEndDrag,
}) => {
  const splitRef = useRef<HTMLDivElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const resizeDockSplit = useEditorStore((s) => s.resizeDockSplit);

  if (node.type === 'tabs') {
    return (
      <DockGroupView
        group={node}
        draggingPanel={draggingPanel}
        onStartDrag={onStartDrag}
        onEndDrag={onEndDrag}
      />
    );
  }

  const startResize = (index: number, e: React.MouseEvent) => {
    e.preventDefault();
    setDraggingIdx(index);
    let lastPos = node.direction === 'row' ? e.clientX : e.clientY;

    const onMove = (ev: MouseEvent) => {
      const container = splitRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const totalPx = node.direction === 'row' ? rect.width : rect.height;
      if (totalPx <= 0) return;
      const currentPos = node.direction === 'row' ? ev.clientX : ev.clientY;
      const deltaPx = currentPos - lastPos;
      lastPos = currentPos;
      const deltaPct = (deltaPx / totalPx) * 100;
      if (Math.abs(deltaPct) > 0.01) {
        resizeDockSplit(node.id, index, deltaPct);
      }
    };

    const onUp = () => {
      setDraggingIdx(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div ref={splitRef} className={`dock-split ${node.direction}`}>
      {node.children.map((child, idx) => (
        <React.Fragment key={child.id}>
          <div className="dock-child" style={{ flex: `${node.sizes[idx] ?? 50} 1 0%` }}>
            <DockNodeView
              node={child}
              draggingPanel={draggingPanel}
              onStartDrag={onStartDrag}
              onEndDrag={onEndDrag}
            />
          </div>
          {idx < node.children.length - 1 && (
            <div
              className={`dock-splitter ${node.direction} ${draggingIdx === idx ? 'dragging' : ''}`}
              onMouseDown={(e) => startResize(idx, e)}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

export const DockWorkspace: React.FC = () => {
  const dockTree = useEditorStore((s) => s.dockTree);
  const maximizedPanel = useEditorStore((s) => s.maximizedPanel);
  const [draggingPanel, setDraggingPanel] = useState<DockPanelId | null>(null);

  const effectiveNode: DockNode = maximizedPanel
    ? {
        type: 'tabs',
        id: 'maximized-group',
        tabs: [maximizedPanel],
        activeTab: maximizedPanel,
      }
    : dockTree;

  return (
    <main className="dock-workspace">
      <DockNodeView
        node={effectiveNode}
        draggingPanel={draggingPanel}
        onStartDrag={setDraggingPanel}
        onEndDrag={() => setDraggingPanel(null)}
      />
    </main>
  );
};
