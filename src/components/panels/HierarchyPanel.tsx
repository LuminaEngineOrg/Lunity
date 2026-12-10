import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Package,
  Plus,
  Search,
  Sun,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import { buildFlatHierarchy } from '../../core/sceneBridge';
import type { SceneNodeData } from '../../core/types';
import { useEditorStore } from '../../store/useEditorStore';
import { ContextMenu, type ContextMenuItem, type ContextMenuState } from '../ContextMenu';

const CREATE_ITEMS: Array<{
  kind:
    | 'empty'
    | 'box'
    | 'sphere'
    | 'capsule'
    | 'cylinder'
    | 'cone'
    | 'plane'
    | 'torus'
    | 'light'
    | 'point-light'
    | 'spot-light'
    | 'camera'
    | 'audio';
  label: string;
  group: string;
}> = [
  { kind: 'empty', label: 'Create Empty', group: 'Basic' },
  { kind: 'box', label: 'Cube', group: '3D Object' },
  { kind: 'sphere', label: 'Sphere', group: '3D Object' },
  { kind: 'capsule', label: 'Capsule', group: '3D Object' },
  { kind: 'cylinder', label: 'Cylinder', group: '3D Object' },
  { kind: 'cone', label: 'Cone', group: '3D Object' },
  { kind: 'plane', label: 'Plane', group: '3D Object' },
  { kind: 'torus', label: 'Torus', group: '3D Object' },
  { kind: 'light', label: 'Directional Light', group: 'Light' },
  { kind: 'point-light', label: 'Point Light', group: 'Light' },
  { kind: 'spot-light', label: 'Spot Light', group: 'Light' },
  { kind: 'camera', label: 'Camera', group: 'Rendering' },
  { kind: 'audio', label: 'Audio Source', group: 'Audio' },
];

export const HierarchyPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const sceneDirty = useEditorStore((s) => s.sceneDirty);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const prefabIsolation = useEditorStore((s) => s.prefabIsolation);

  const selectNode = useEditorStore((s) => s.selectNode);
  const selectNodeRange = useEditorStore((s) => s.selectNodeRange);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);
  const duplicateSelectedNodes = useEditorStore((s) => s.duplicateSelectedNodes);
  const deleteSelectedNodes = useEditorStore((s) => s.deleteSelectedNodes);
  const reparentNode = useEditorStore((s) => s.reparentNode);
  const renameNode = useEditorStore((s) => s.renameNode);
  const updateNodePatch = useEditorStore((s) => s.updateNodePatch);
  const requestFocusSelected = useEditorStore((s) => s.requestFocusSelected);
  const createPrefabFromNode = useEditorStore((s) => s.createPrefabFromNode);
  const exitPrefabIsolation = useEditorStore((s) => s.exitPrefabIsolation);

  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | '__root__' | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const createMenuRef = useRef<HTMLDivElement>(null);

  const buildCreateMenuItems = (parentId: string | null): ContextMenuItem[] => [
    {
      label: parentId ? 'Create Empty Child' : 'Create Empty',
      onClick: () => createSceneNode('empty', parentId),
    },
    {
      label: '3D Object',
      children: [
        { label: 'Cube', onClick: () => createSceneNode('box', parentId) },
        { label: 'Sphere', onClick: () => createSceneNode('sphere', parentId) },
        { label: 'Capsule', onClick: () => createSceneNode('capsule', parentId) },
        { label: 'Cylinder', onClick: () => createSceneNode('cylinder', parentId) },
        { label: 'Cone', onClick: () => createSceneNode('cone', parentId) },
        { label: 'Plane', onClick: () => createSceneNode('plane', parentId) },
        { label: 'Torus', onClick: () => createSceneNode('torus', parentId) },
      ],
    },
    {
      label: 'Light',
      children: [
        { label: 'Directional Light', onClick: () => createSceneNode('light', parentId) },
        { label: 'Point Light', onClick: () => createSceneNode('point-light', parentId) },
        { label: 'Spot Light', onClick: () => createSceneNode('spot-light', parentId) },
      ],
    },
    { label: 'Camera', onClick: () => createSceneNode('camera', parentId) },
    { label: 'Audio Source', onClick: () => createSceneNode('audio', parentId) },
  ];

  const openHierarchyMenu = (e: React.MouseEvent, targetNode: SceneNodeData | null) => {
    e.preventDefault();
    e.stopPropagation();

    if (targetNode) {
      if (!selectedNodeIds.includes(targetNode.id)) {
        selectNode(targetNode.id, false);
      }
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
          {
            label: 'Rename',
            shortcut: 'F2',
            onClick: () => {
              setRenamingId(targetNode.id);
              setRenameDraft(targetNode.name);
            },
          },
          {
            label: 'Duplicate',
            shortcut: 'Ctrl+D',
            onClick: () => duplicateSelectedNodes(),
          },
          {
            label: 'Delete',
            shortcut: 'Del',
            danger: true,
            onClick: () => deleteSelectedNodes(),
          },
          { type: 'separator' },
          {
            label: 'Focus in Scene',
            shortcut: 'F',
            onClick: () => {
              selectNode(targetNode.id, false);
              requestFocusSelected();
            },
          },
          {
            label: 'Active',
            checked: targetNode.active,
            onClick: () =>
              updateNodePatch(targetNode.id, { active: !targetNode.active }, `Toggle Active (${targetNode.name})`),
          },
          {
            label: 'Visible in Scene',
            checked: targetNode.visible,
            onClick: () =>
              updateNodePatch(targetNode.id, { visible: !targetNode.visible }, `Toggle Visible (${targetNode.name})`),
          },
          {
            label: 'Locked',
            checked: targetNode.locked,
            onClick: () =>
              updateNodePatch(targetNode.id, { locked: !targetNode.locked }, `Toggle Lock (${targetNode.name})`),
          },
          {
            label: 'Create Prefab',
            onClick: () => void createPrefabFromNode(targetNode.id),
          },
          { type: 'separator' },
          ...buildCreateMenuItems(targetNode.id),
        ],
      });
    } else {
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: buildCreateMenuItems(null),
      });
    }
  };

  const flatItems = useMemo(
    () => buildFlatHierarchy(scene.nodes, collapsed, search),
    [scene.nodes, collapsed, search]
  );

  const orderedIds = useMemo(() => flatItems.map((i) => i.node.id), [flatItems]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setCreateOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'F2' && selectedNodeIds.length === 1) {
        const node = scene.nodes.find((n) => n.id === selectedNodeIds[0]);
        if (node) {
          e.preventDefault();
          setRenamingId(node.id);
          setRenameDraft(node.name);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNodeIds, scene.nodes]);

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      renameNode(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
  };

  const iconForNode = (node: SceneNodeData) => {
    if (node.prefabInstance) return <Package size={13} style={{ color: '#60a5fa' }} />;
    if (node.camera) return <Camera size={13} style={{ color: 'var(--accent)' }} />;
    if (node.light) return <Sun size={13} style={{ color: 'var(--accent-warn)' }} />;
    if (node.components.some((c) => c.type === 'AudioSourceComponent'))
      return <Volume2 size={13} style={{ color: '#c084fc' }} />;
    return <Box size={13} style={{ color: 'var(--accent-green)' }} />;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div className="panel-toolbar">
        <div className="menu-trigger-wrap" ref={createMenuRef}>
          <button
            className="icon-btn primary"
            title="Create GameObject"
            onClick={() => setCreateOpen((o) => !o)}
          >
            <Plus size={12} />
            <ChevronDown size={11} />
          </button>
          {createOpen && (
            <div className="menu-dropdown" style={{ minWidth: 190 }}>
              {CREATE_ITEMS.map((item) => (
                <button
                  key={item.kind}
                  className="menu-item"
                  onClick={() => {
                    setCreateOpen(false);
                    createSceneNode(item.kind, selectedNodeIds[0] ?? null);
                  }}
                >
                  <span>{item.label}</span>
                  <span className="menu-shortcut">{item.group}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="search-input-wrap">
          <Search size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            className="search-input"
            placeholder="Filter (name, t:Tag, c:Comp)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 3 }}>
          <button
            className="icon-btn"
            title="Create Prefab (.luprefab.json) from selected GameObject"
            disabled={selectedNodeIds.length !== 1 || Boolean(prefabIsolation)}
            onClick={() => void createPrefabFromNode(selectedNodeIds[0])}
          >
            <Package size={12} />
          </button>
          <button
            className="icon-btn"
            title="Duplicate Selected (Ctrl+D)"
            disabled={selectedNodeIds.length === 0}
            onClick={duplicateSelectedNodes}
          >
            <Copy size={12} />
          </button>
          <button
            className="icon-btn"
            title="Delete Selected (Del)"
            disabled={selectedNodeIds.length === 0}
            onClick={deleteSelectedNodes}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Prefab Isolation Mode Breadcrumb Banner */}
      {prefabIsolation && (
        <div className="prefab-isolation-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <button
              className="icon-btn"
              title="Discard & return to Scene"
              onClick={() => void exitPrefabIsolation(false)}
            >
              <ArrowLeft size={12} />
            </button>
            <Package size={13} style={{ color: '#60a5fa', flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong>{prefabIsolation.prefabName}</strong>
            </span>
          </div>
          <button
            className="icon-btn primary"
            onClick={() => void exitPrefabIsolation(true)}
            title="Save Prefab & propagate to all Scene instances"
          >
            Save &amp; Back
          </button>
        </div>
      )}

      {/* Scene Root Header (drop here to unparent to root) */}
      <div
        className={`hierarchy-scene-header ${dropTargetId === '__root__' ? 'drop-target' : ''}`}
        onDragOver={(e) => {
          if (!dragNodeId) return;
          e.preventDefault();
          setDropTargetId('__root__');
        }}
        onDragLeave={() => setDropTargetId(null)}
        onDrop={(e) => {
          e.preventDefault();
          const dragged = e.dataTransfer.getData('text/lunity-node') || dragNodeId;
          setDropTargetId(null);
          setDragNodeId(null);
          if (dragged) reparentNode(dragged, null);
        }}
      >
        <span>
          <strong>{scene.name}.luscene</strong>
          {sceneDirty ? ' *' : ''}
        </span>
        <span className="tree-tag">{scene.nodes.length} objects</span>
      </div>

      <div
        className="panel-content"
        style={{ padding: 4 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) selectNode(null);
        }}
        onContextMenu={(e) => openHierarchyMenu(e, null)}
      >
        {flatItems.map(({ node, depth, hasChildren }) => {
          const isSelected = selectedNodeIds.includes(node.id);
          const isCollapsed = collapsed.has(node.id);
          const isDropTarget = dropTargetId === node.id;

          return (
            <div
              key={node.id}
              className={`tree-row ${isSelected ? 'selected' : ''} ${isDropTarget ? 'drop-target' : ''} ${!node.active ? 'inactive-node' : ''}`}
              style={{ paddingLeft: 6 + depth * 14 }}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/lunity-node', node.id);
                e.dataTransfer.effectAllowed = 'move';
                setDragNodeId(node.id);
              }}
              onDragEnd={() => {
                setDragNodeId(null);
                setDropTargetId(null);
              }}
              onDragOver={(e) => {
                if (!dragNodeId || dragNodeId === node.id) return;
                e.preventDefault();
                setDropTargetId(node.id);
              }}
              onDragLeave={() => {
                if (dropTargetId === node.id) setDropTargetId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const dragged = e.dataTransfer.getData('text/lunity-node') || dragNodeId;
                setDropTargetId(null);
                setDragNodeId(null);
                if (dragged && dragged !== node.id) {
                  reparentNode(dragged, node.id);
                }
              }}
              onClick={(e) => {
                if (e.shiftKey) {
                  selectNodeRange(orderedIds, node.id);
                } else {
                  selectNode(node.id, e.ctrlKey || e.metaKey);
                }
              }}
              onDoubleClick={() => {
                selectNode(node.id, false);
                requestFocusSelected();
              }}
              onContextMenu={(e) => openHierarchyMenu(e, node)}
            >
              <div className="tree-row-main">
                <button
                  className="tree-chevron"
                  style={{ visibility: hasChildren ? 'visible' : 'hidden' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                >
                  {isCollapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
                </button>
                {iconForNode(node)}
                {renamingId === node.id ? (
                  <input
                    className="field-input"
                    style={{ height: 20, width: 130, fontFamily: 'var(--font-ui)' }}
                    autoFocus
                    value={renameDraft}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                  />
                ) : (
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: node.prefabInstance ? '#7dd3fc' : undefined,
                    }}
                  >
                    {node.name}
                  </span>
                )}
              </div>

              <div className="tree-row-actions">
                <button
                  className="tree-mini-btn"
                  title={node.visible ? 'Hide in Scene' : 'Show in Scene'}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNodePatch(node.id, { visible: !node.visible }, `Toggle Visible (${node.name})`);
                  }}
                >
                  {node.visible ? <Eye size={11} /> : <EyeOff size={11} style={{ color: 'var(--accent-warn)' }} />}
                </button>
                <button
                  className="tree-mini-btn"
                  title={node.locked ? 'Unlock Selection' : 'Lock Selection'}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNodePatch(node.id, { locked: !node.locked }, `Toggle Lock (${node.name})`);
                  }}
                >
                  {node.locked ? <Lock size={11} style={{ color: 'var(--accent-danger)' }} /> : <Unlock size={11} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  );
};
