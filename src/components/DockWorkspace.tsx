import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  Box,
  Code2,
  ExternalLink,
  FolderTree,
  Gamepad2,
  ListTree,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { listOpenPanels } from '../core/dockLayout';
import type { DockDropZone, DockNode, DockPanelId, DockTabGroupNode } from '../core/types';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';
import { renderPanelContent } from './panels/CorePanels';

export const PANEL_ICONS: Record<DockPanelId, React.ReactNode> = {
  scene: <Box size={12} />,
  game: <Gamepad2 size={12} />,
  hierarchy: <ListTree size={12} />,
  inspector: <SlidersHorizontal size={12} />,
  project: <FolderTree size={12} />,
  console: <Terminal size={12} />,
  scripts: <Code2 size={12} />,
};

interface ActivePanelDrag {
  panelId: DockPanelId;
  sourceGroupId: string | null; // null when dragging from a floating panel
  clientX: number;
  clientY: number;
  screenX: number;
  screenY: number;
  hoverGroupId: string | null;
  hoverZone: DockDropZone | null;
  hoverTabIndex: number | null;
  outsideWindow: boolean;
}

function detectDropTarget(
  clientX: number,
  clientY: number,
  sourceGroupId: string | null
): {
  hoverGroupId: string | null;
  hoverZone: DockDropZone | null;
  hoverTabIndex: number | null;
  outsideWindow: boolean;
} {
  const edgeMargin = 14;
  const outsideWindow =
    clientX <= edgeMargin ||
    clientY <= edgeMargin ||
    clientX >= window.innerWidth - edgeMargin ||
    clientY >= window.innerHeight - edgeMargin;

  if (outsideWindow) {
    return { hoverGroupId: null, hoverZone: null, hoverTabIndex: null, outsideWindow: true };
  }

  const groupEls = document.querySelectorAll<HTMLElement>('[data-dock-group-id]');
  for (const el of groupEls) {
    const rect = el.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      const groupId = el.dataset.dockGroupId || null;
      if (!groupId) continue;

      // Pointer inside tab bar -> merge tab or reorder within same group
      if (clientY - rect.top <= 32) {
        let hoverTabIndex: number | null = null;
        if (groupId === sourceGroupId) {
          const tabs = Array.from(el.querySelectorAll<HTMLElement>('[data-dock-tab-index]'));
          hoverTabIndex = tabs.length;
          for (let i = 0; i < tabs.length; i++) {
            const tr = tabs[i].getBoundingClientRect();
            if (clientX < tr.left + tr.width * 0.5) {
              hoverTabIndex = i;
              break;
            }
          }
        }
        return { hoverGroupId: groupId, hoverZone: 'center', hoverTabIndex, outsideWindow: false };
      }

      const rx = (clientX - rect.left) / Math.max(1, rect.width);
      const ry = (clientY - rect.top) / Math.max(1, rect.height);
      let zone: DockDropZone = 'center';
      if (rx < 0.24) zone = 'left';
      else if (rx > 0.76) zone = 'right';
      else if (ry < 0.26) zone = 'top';
      else if (ry > 0.76) zone = 'bottom';

      return { hoverGroupId: groupId, hoverZone: zone, hoverTabIndex: null, outsideWindow: false };
    }
  }

  return { hoverGroupId: null, hoverZone: null, hoverTabIndex: null, outsideWindow: false };
}

interface DockGroupViewProps {
  group: DockTabGroupNode;
  drag: ActivePanelDrag | null;
  canDetach: boolean;
  onPointerDragInit: (panelId: DockPanelId, sourceGroupId: string, e: React.MouseEvent) => void;
}

const DockGroupView: React.FC<DockGroupViewProps> = ({
  group,
  drag,
  canDetach,
  onPointerDragInit,
}) => {
  const settings = useEditorStore((s) => s.settings);
  const focusedPanel = useEditorStore((s) => s.focusedPanel);
  const maximizedPanel = useEditorStore((s) => s.maximizedPanel);
  const selectDockTab = useEditorStore((s) => s.selectDockTab);
  const closeDockTab = useEditorStore((s) => s.closeDockTab);
  const detachDockPanel = useEditorStore((s) => s.detachDockPanel);
  const setFocusedPanel = useEditorStore((s) => s.setFocusedPanel);
  const toggleMaximizePanel = useEditorStore((s) => s.toggleMaximizePanel);

  const t = getTranslations(settings.language);
  const isFocused = group.tabs.includes(focusedPanel);
  const isMaximized = maximizedPanel === group.activeTab;
  const isDropTarget = drag && drag.hoverGroupId === group.id && !drag.outsideWindow;

  return (
    <div
      data-dock-group-id={group.id}
      className={`dock-group ${isFocused ? 'focused' : ''}`}
      onMouseDown={() => setFocusedPanel(group.activeTab)}
    >
      <div className="dock-tabbar">
        <div className="dock-tabs">
          {group.tabs.map((panelId, idx) => {
            const active = panelId === group.activeTab;
            const isBeingDragged = drag?.panelId === panelId;
            const showInsertBefore =
              isDropTarget &&
              drag.sourceGroupId === group.id &&
              drag.hoverTabIndex === idx;
            return (
              <div
                key={panelId}
                data-dock-tab-index={idx}
                className={`dock-tab ${active ? 'active' : ''} ${isBeingDragged ? 'dragging' : ''} ${showInsertBefore ? 'insert-before' : ''}`}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  if ((e.target as HTMLElement).closest('button')) return;
                  onPointerDragInit(panelId, group.id, e);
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
            disabled={!canDetach}
            title={
              settings.language === 'ru'
                ? 'Вынести панель в отдельное окно (или перетащите вкладку за край окна)'
                : 'Pop out panel into separate window (or drag tab outside window)'
            }
            onClick={(e) => {
              e.stopPropagation();
              void detachDockPanel(group.activeTab, {
                title: `Lunity — ${t.panels[group.activeTab]}`,
                screenX: e.screenX,
                screenY: e.screenY,
                clientX: e.clientX,
                clientY: e.clientY,
              });
            }}
          >
            <ExternalLink size={12} />
          </button>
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

      {isDropTarget && drag.hoverZone && drag.hoverTabIndex === null && (
        <div className="dock-drop-overlay">
          <div className={`dock-drop-highlight ${drag.hoverZone}`} />
        </div>
      )}
    </div>
  );
};

interface DockNodeViewProps {
  node: DockNode;
  drag: ActivePanelDrag | null;
  canDetach: boolean;
  onPointerDragInit: (panelId: DockPanelId, sourceGroupId: string, e: React.MouseEvent) => void;
}

const DockNodeView: React.FC<DockNodeViewProps> = ({
  node,
  drag,
  canDetach,
  onPointerDragInit,
}) => {
  const splitRef = useRef<HTMLDivElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const resizeDockSplit = useEditorStore((s) => s.resizeDockSplit);

  if (node.type === 'tabs') {
    return (
      <DockGroupView
        group={node}
        drag={drag}
        canDetach={canDetach}
        onPointerDragInit={onPointerDragInit}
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
              drag={drag}
              canDetach={canDetach}
              onPointerDragInit={onPointerDragInit}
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

interface FloatingPanelCardProps {
  panelId: DockPanelId;
  x: number;
  y: number;
  width: number;
  height: number;
  onStartRedockDrag: (panelId: DockPanelId, e: React.MouseEvent) => void;
}

const FloatingPanelCard: React.FC<FloatingPanelCardProps> = ({
  panelId,
  x,
  y,
  width,
  height,
  onStartRedockDrag,
}) => {
  const settings = useEditorStore((s) => s.settings);
  const focusedPanel = useEditorStore((s) => s.focusedPanel);
  const setFocusedPanel = useEditorStore((s) => s.setFocusedPanel);
  const updateFloatingPanel = useEditorStore((s) => s.updateFloatingPanel);
  const redockPanel = useEditorStore((s) => s.redockPanel);
  const detachDockPanel = useEditorStore((s) => s.detachDockPanel);

  const t = getTranslations(settings.language);
  const isFocused = focusedPanel === panelId;

  const startMove = (e: React.MouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    setFocusedPanel(panelId);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = x;
    const origY = y;

    const onMove = (ev: MouseEvent) => {
      // Hold Shift while dragging header to snap back into dock zones
      if (ev.shiftKey) {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        onStartRedockDrag(panelId, e);
        return;
      }
      const nx = Math.max(4, Math.min(window.innerWidth - 120, origX + (ev.clientX - startX)));
      const ny = Math.max(36, Math.min(window.innerHeight - 60, origY + (ev.clientY - startY)));
      updateFloatingPanel(panelId, { x: nx, y: ny });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = width;
    const origH = height;

    const onMove = (ev: MouseEvent) => {
      const nw = Math.max(300, origW + (ev.clientX - startX));
      const nh = Math.max(200, origH + (ev.clientY - startY));
      updateFloatingPanel(panelId, { width: nw, height: nh });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className={`floating-panel-window ${isFocused ? 'focused' : ''}`}
      style={{ left: x, top: y, width, height, zIndex: isFocused ? 46 : 42 }}
      onMouseDown={() => setFocusedPanel(panelId)}
    >
      <div className="floating-panel-header" onMouseDown={startMove}>
        <div className="floating-panel-title">
          {PANEL_ICONS[panelId]}
          <span>{t.panels[panelId]}</span>
        </div>
        <div className="dock-tab-actions">
          <button
            className="dock-action-btn"
            title={settings.language === 'ru' ? 'Открыть в отдельном окне' : 'Open in separate window'}
            onClick={(e) => {
              e.stopPropagation();
              void detachDockPanel(panelId, {
                title: `Lunity — ${t.panels[panelId]}`,
                screenX: e.screenX,
                screenY: e.screenY,
                width,
                height,
              });
            }}
          >
            <ExternalLink size={12} />
          </button>
          <button
            className="dock-action-btn"
            title={settings.language === 'ru' ? 'Вернуть в основное окно' : 'Dock back to main window'}
            onClick={() => redockPanel(panelId)}
          >
            <ArrowDownLeft size={12} />
          </button>
        </div>
      </div>
      <div className="dock-body">{renderPanelContent(panelId)}</div>
      <div className="floating-resize-handle" onMouseDown={startResize} />
    </div>
  );
};

export const DockWorkspace: React.FC = () => {
  const dockTree = useEditorStore((s) => s.dockTree);
  const maximizedPanel = useEditorStore((s) => s.maximizedPanel);
  const floatingPanels = useEditorStore((s) => s.floatingPanels);
  const settings = useEditorStore((s) => s.settings);
  const moveDockTab = useEditorStore((s) => s.moveDockTab);
  const reorderDockTab = useEditorStore((s) => s.reorderDockTab);
  const detachDockPanel = useEditorStore((s) => s.detachDockPanel);

  const [drag, setDrag] = useState<ActivePanelDrag | null>(null);
  const dragRef = useRef<ActivePanelDrag | null>(null);
  dragRef.current = drag;

  const t = getTranslations(settings.language);
  const openPanelCount = listOpenPanels(dockTree).length;
  const canDetach = openPanelCount > 1 && !maximizedPanel;

  useEffect(() => {
    if (drag) {
      document.body.classList.add('lunity-dragging-panel');
    } else {
      document.body.classList.remove('lunity-dragging-panel');
    }
    return () => {
      document.body.classList.remove('lunity-dragging-panel');
    };
  }, [drag]);

  const startPointerDrag = (
    panelId: DockPanelId,
    sourceGroupId: string | null,
    downEvent: React.MouseEvent
  ) => {
    const startX = downEvent.clientX;
    const startY = downEvent.clientY;
    let activated = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cleanup();
        setDrag(null);
      }
    };

    const onMove = (ev: MouseEvent) => {
      if (!activated) {
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (dist < 6) return;
        activated = true;
      }
      const target = detectDropTarget(ev.clientX, ev.clientY, sourceGroupId);
      const next: ActivePanelDrag = {
        panelId,
        sourceGroupId,
        clientX: ev.clientX,
        clientY: ev.clientY,
        screenX: ev.screenX,
        screenY: ev.screenY,
        ...target,
      };
      dragRef.current = next;
      setDrag(next);
    };

    const onUp = (ev: MouseEvent) => {
      const current = dragRef.current;
      cleanup();
      setDrag(null);

      if (!activated || !current) return;

      const finalTarget = detectDropTarget(ev.clientX, ev.clientY, sourceGroupId);
      if (finalTarget.outsideWindow) {
        if (canDetach || sourceGroupId === null) {
          void detachDockPanel(panelId, {
            title: `Lunity — ${t.panels[panelId]}`,
            screenX: ev.screenX,
            screenY: ev.screenY,
            clientX: ev.clientX,
            clientY: ev.clientY,
          });
        }
        return;
      }

      if (finalTarget.hoverGroupId) {
        if (
          finalTarget.hoverGroupId === sourceGroupId &&
          finalTarget.hoverTabIndex !== null
        ) {
          reorderDockTab(finalTarget.hoverGroupId, panelId, finalTarget.hoverTabIndex);
        } else if (finalTarget.hoverZone) {
          moveDockTab(panelId, finalTarget.hoverGroupId, finalTarget.hoverZone);
        }
      }
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('keydown', onKeyDown);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKeyDown);
  };

  const effectiveNode: DockNode = maximizedPanel
    ? {
        type: 'tabs',
        id: 'maximized-group',
        tabs: [maximizedPanel],
        activeTab: maximizedPanel,
      }
    : dockTree;

  const isRu = settings.language === 'ru';
  const ghostHint = drag
    ? drag.outsideWindow
      ? canDetach || drag.sourceGroupId === null
        ? isRu
          ? 'Отпустите, чтобы вынести в отдельное окно'
          : 'Release to pop out into separate window'
        : isRu
          ? 'Нельзя вынести последнюю панель'
          : 'Cannot detach last remaining panel'
      : drag.hoverTabIndex !== null
        ? isRu
          ? 'Переставить вкладку'
          : 'Reorder tab'
        : drag.hoverZone === 'center'
          ? isRu
            ? 'Объединить вкладкой'
            : 'Merge into tab group'
          : drag.hoverZone
            ? isRu
              ? `Закрепить (${drag.hoverZone})`
              : `Dock (${drag.hoverZone})`
            : isRu
              ? 'Перетащите к краю окна, чтобы вынести'
              : 'Drag past window edge to pop out'
    : '';

  return (
    <main className="dock-workspace">
      <DockNodeView
        node={effectiveNode}
        drag={drag}
        canDetach={canDetach}
        onPointerDragInit={(panelId, groupId, e) => startPointerDrag(panelId, groupId, e)}
      />

      {floatingPanels.map((fp) => (
        <FloatingPanelCard
          key={fp.panelId}
          panelId={fp.panelId}
          x={fp.x}
          y={fp.y}
          width={fp.width}
          height={fp.height}
          onStartRedockDrag={(panelId, e) => startPointerDrag(panelId, null, e)}
        />
      ))}

      {drag && (
        <div
          className={`dock-drag-ghost ${drag.outsideWindow ? 'detach-ready' : ''}`}
          style={{
            left: Math.max(8, Math.min(window.innerWidth - 220, drag.clientX + 14)),
            top: Math.max(8, Math.min(window.innerHeight - 54, drag.clientY + 14)),
          }}
        >
          <div className="dock-drag-ghost-title">
            {PANEL_ICONS[drag.panelId]}
            <span>{t.panels[drag.panelId]}</span>
          </div>
          <div className="dock-drag-ghost-hint">{ghostHint}</div>
        </div>
      )}
    </main>
  );
};
