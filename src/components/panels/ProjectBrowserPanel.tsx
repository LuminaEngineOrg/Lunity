import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Image,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  classifyAssetKind,
  isLuBenchEditable,
  SAMPLE_LUBENCH_HOLO_SHADER,
} from '../../core/luBenchBridge';
import { ProjectFS } from '../../core/projectFs';
import { generateComponentTemplate } from '../../core/scriptRuntime';
import type { AssetKind, AssetMetaFile, FsEntry } from '../../core/types';
import { useEditorStore } from '../../store/useEditorStore';
import { ContextMenu, type ContextMenuItem, type ContextMenuState } from '../ContextMenu';

type AssetFilter = 'all' | 'lubench' | 'prefab' | 'lushader' | 'scene' | 'script' | 'model' | 'texture';

export const ProjectBrowserPanel: React.FC = () => {
  const entries = useEditorStore((s) => s.projectEntries);
  const activeProject = useEditorStore((s) => s.activeProject);
  const projectRootPath = useEditorStore((s) => s.projectRootPath);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const settings = useEditorStore((s) => s.settings);

  const refreshProjectTree = useEditorStore((s) => s.refreshProjectTree);
  const importAssetsToProject = useEditorStore((s) => s.importAssetsToProject);
  const instantiateAssetInScene = useEditorStore((s) => s.instantiateAssetInScene);
  const applyShaderAssetToNode = useEditorStore((s) => s.applyShaderAssetToNode);
  const deleteProjectAsset = useEditorStore((s) => s.deleteProjectAsset);
  const loadSceneFile = useEditorStore((s) => s.loadSceneFile);
  const createPrefabFromNode = useEditorStore((s) => s.createPrefabFromNode);
  const openPrefabIsolation = useEditorStore((s) => s.openPrefabIsolation);
  const openScriptFile = useEditorStore((s) => s.openScriptFile);
  const createNewScript = useEditorStore((s) => s.createNewScript);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const log = useEditorStore((s) => s.log);

  const [currentFolder, setCurrentFolder] = useState<string>('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AssetFilter>('all');
  const [tileSize, setTileSize] = useState(112);
  const [selectedAsset, setSelectedAsset] = useState<FsEntry | null>(null);
  const [selectedMeta, setSelectedMeta] = useState<AssetMetaFile | null>(null);
  const [dragOverBrowser, setDragOverBrowser] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Exclude .meta sidecar files from visual browsing
  const visibleEntries = useMemo(
    () => entries.filter((e) => !e.name.endsWith('.meta')),
    [entries]
  );

  const folders = useMemo(
    () => visibleEntries.filter((e) => e.isDir).sort((a, b) => a.relPath.localeCompare(b.relPath)),
    [visibleEntries]
  );

  const displayedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isFilteringGlobally = Boolean(q) || filter !== 'all';

    return visibleEntries.filter((entry) => {
      const kind = classifyAssetKind(entry.relPath, entry.isDir);
      if (isFilteringGlobally) {
        if (entry.isDir) return false;
        if (filter === 'lubench') {
          if (!isLuBenchEditable(kind)) return false;
        } else if (filter !== 'all' && kind !== filter) {
          return false;
        }
        if (q && !entry.relPath.toLowerCase().includes(q) && !kind.includes(q)) {
          return false;
        }
        return true;
      }

      // Normal folder browsing: show direct children of currentFolder
      const lastSlash = entry.relPath.lastIndexOf('/');
      const parentDir = lastSlash >= 0 ? entry.relPath.slice(0, lastSlash) : '';
      return parentDir === currentFolder;
    });
  }, [visibleEntries, currentFolder, search, filter]);

  const selectAssetAndLoadMeta = async (entry: FsEntry) => {
    setSelectedAsset(entry);
    setSelectedMeta(null);
    if (!entry.isDir && projectRootPath) {
      try {
        const metaRaw = await ProjectFS.readFile(projectRootPath, `${entry.relPath}.meta`);
        setSelectedMeta(JSON.parse(metaRaw) as AssetMetaFile);
      } catch {
        setSelectedMeta(null);
      }
    }
  };

  const handleImportFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const payload: Array<{ name: string; content: string }> = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      payload.push({ name: file.name, content: text });
    }
    await importAssetsToProject(payload, currentFolder || 'Assets');
  };

  const handleOpenInLuBench = async (entry: FsEntry) => {
    try {
      await ProjectFS.launchLuBench(settings.lubenchPath, entry.path);
      log('info', `Opened "${entry.name}" in LuBench Studio`, 'Lunity.LuBench');
    } catch (err) {
      log('warn', String(err), 'Lunity.LuBench');
      setSettingsOpen(true);
    }
  };

  const handleActivateEntry = (entry: FsEntry) => {
    if (entry.isDir) {
      setCurrentFolder(entry.relPath);
      setSelectedAsset(null);
      return;
    }
    const kind = classifyAssetKind(entry.relPath, false);
    if (kind === 'scene') {
      void loadSceneFile(entry.relPath);
    } else if (kind === 'script') {
      void openScriptFile(entry.relPath);
    } else if (kind === 'luasset' || kind === 'prefab' || kind === 'lubench') {
      void instantiateAssetInScene(entry.relPath);
    } else if (kind === 'lushader') {
      const targetId = selectedNodeIds[0];
      if (targetId) {
        void applyShaderAssetToNode(entry.relPath, targetId);
      } else {
        log('warn', 'Select a GameObject or drag the shader onto a mesh in Scene View.', 'Lunity.Shader');
      }
    }
  };

  const iconForKind = (kind: AssetKind) => {
    switch (kind) {
      case 'folder':
        return <Folder size={24} style={{ color: 'var(--accent-warn)' }} />;
      case 'luasset':
      case 'lubench':
        return <Box size={24} style={{ color: '#38bdf8' }} />;
      case 'prefab':
        return <Package size={24} style={{ color: 'var(--accent)' }} />;
      case 'lushader':
        return <Sparkles size={24} style={{ color: '#c084fc' }} />;
      case 'scene':
        return <FileJson size={24} style={{ color: 'var(--accent-green)' }} />;
      case 'script':
        return <FileCode2 size={24} style={{ color: '#60a5fa' }} />;
      case 'texture':
        return <Image size={24} style={{ color: '#f472b6' }} />;
      default:
        return <FileText size={24} style={{ color: 'var(--text-muted)' }} />;
    }
  };

  const breadcrumbs = currentFolder ? currentFolder.split('/') : [];
  const selectedKind = selectedAsset
    ? classifyAssetKind(selectedAsset.relPath, selectedAsset.isDir)
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Top Browser Toolbar */}
      <div className="panel-toolbar" style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            className="icon-btn primary"
            disabled={!activeProject}
            onClick={() => fileInputRef.current?.click()}
            title="Import .luasset.json / .luprefab.json / .lushader.json / .lubench.json / .glb / .ts"
          >
            <Upload size={12} />
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,.luasset,.luprefab,.lushader,.lubench,.luscene,.glb,.gltf,.obj,.png,.jpg,.webp,.ts,.js"
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            className="icon-btn"
            disabled={!activeProject}
            onClick={() => void refreshProjectTree()}
            title="Refresh Project Assets"
          >
            <RefreshCw size={12} />
          </button>
        </div>

        <div className="search-input-wrap" style={{ maxWidth: 220 }}>
          <Search size={11} style={{ color: 'var(--text-muted)' }} />
          <input
            className="search-input"
            placeholder="Search assets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          {(
            [
              ['all', 'All'],
              ['lubench', 'LuBench'],
              ['prefab', 'Prefabs'],
              ['lushader', 'Shaders'],
              ['scene', 'Scenes'],
              ['script', 'Scripts'],
            ] as Array<[AssetFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              className={`icon-btn ${filter === id ? 'primary' : ''}`}
              style={{ height: 22, padding: '0 7px' }}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
          <input
            type="range"
            min={84}
            max={164}
            value={tileSize}
            onChange={(e) => setTileSize(Number(e.target.value))}
            title="Tile Size"
            style={{ width: 64 }}
          />
        </div>
      </div>

      {/* Two-Pane Body: Folder Tree + Asset Grid */}
      <div className="project-split">
        <aside className="project-tree-pane">
          <div
            className={`tree-row ${currentFolder === '' ? 'selected' : ''}`}
            onClick={() => {
              setCurrentFolder('');
              setFilter('all');
            }}
          >
            <div className="tree-row-main">
              <FolderOpen size={13} style={{ color: 'var(--accent-warn)' }} />
              <strong>{activeProject?.name ?? 'Project'}</strong>
            </div>
          </div>

          {folders.map((folder) => {
            const depth = folder.relPath.split('/').length - 1;
            return (
              <div
                key={folder.relPath}
                className={`tree-row ${currentFolder === folder.relPath ? 'selected' : ''}`}
                style={{ paddingLeft: 12 + depth * 12 }}
                onClick={() => {
                  setCurrentFolder(folder.relPath);
                  setFilter('all');
                }}
              >
                <div className="tree-row-main">
                  <Folder size={12} style={{ color: 'var(--accent-warn)' }} />
                  <span>{folder.name}</span>
                </div>
              </div>
            );
          })}
        </aside>

        <div
          className={`project-grid-pane ${dragOverBrowser ? 'drop-target' : ''}`}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes('Files') ||
              e.dataTransfer.types.includes('text/lunity-node')
            ) {
              e.preventDefault();
              setDragOverBrowser(true);
            }
          }}
          onDragLeave={() => setDragOverBrowser(false)}
          onDrop={(e) => {
            setDragOverBrowser(false);
            const nodeId = e.dataTransfer.getData('text/lunity-node');
            if (nodeId) {
              e.preventDefault();
              void createPrefabFromNode(nodeId, currentFolder || 'Prefabs');
              return;
            }
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              e.preventDefault();
              void handleImportFiles(e.dataTransfer.files);
            }
          }}
        >
          {/* Breadcrumbs */}
          <div className="project-breadcrumbs">
            <button
              className="breadcrumb-btn"
              onClick={() => {
                setCurrentFolder('');
                setFilter('all');
              }}
            >
              Root
            </button>
            {breadcrumbs.map((seg, i) => {
              const path = breadcrumbs.slice(0, i + 1).join('/');
              return (
                <React.Fragment key={path}>
                  <span style={{ opacity: 0.45 }}>/</span>
                  <button className="breadcrumb-btn" onClick={() => setCurrentFolder(path)}>
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div
            className="asset-grid"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${tileSize}px, 1fr))`,
              padding: 8,
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const createSubmenu: ContextMenuItem[] = [
                {
                  label: 'TypeScript Component (.ts)',
                  onClick: () => {
                    const name = `NewBehavior${Math.floor(Math.random() * 90 + 10)}`;
                    void createNewScript(name, generateComponentTemplate(name));
                  },
                },
                {
                  label: 'LuBench Shader (.lushader.json)',
                  onClick: () => {
                    const name = `Shader_${Math.floor(Math.random() * 90 + 10)}.lushader.json`;
                    void importAssetsToProject(
                      [{ name, content: JSON.stringify(SAMPLE_LUBENCH_HOLO_SHADER, null, 2) }],
                      currentFolder || 'Assets/Shaders'
                    );
                  },
                },
              ];
              setContextMenu({
                x: e.clientX,
                y: e.clientY,
                items: [
                  { label: 'Create', children: createSubmenu },
                  { type: 'separator' },
                  {
                    label: 'Import New Asset...',
                    onClick: () => fileInputRef.current?.click(),
                  },
                  {
                    label: 'Refresh',
                    onClick: () => void refreshProjectTree(),
                  },
                ],
              });
            }}
          >
            {displayedItems.map((entry) => {
              const kind = classifyAssetKind(entry.relPath, entry.isDir);
              const isSelected = selectedAsset?.relPath === entry.relPath;
              const isLu = isLuBenchEditable(kind);
              return (
                <div
                  key={entry.relPath}
                  className={`asset-card ${isSelected ? 'selected' : ''}`}
                  draggable={!entry.isDir}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'text/lunity-asset',
                      JSON.stringify({ relPath: entry.relPath, kind })
                    );
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => void selectAssetAndLoadMeta(entry)}
                  onDoubleClick={() => handleActivateEntry(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void selectAssetAndLoadMeta(entry);
                    const items: ContextMenuItem[] = [
                      {
                        label: entry.isDir ? 'Open Folder' : 'Open',
                        onClick: () => handleActivateEntry(entry),
                      },
                    ];
                    if (kind === 'luasset' || kind === 'prefab' || kind === 'lubench') {
                      items.push({
                        label: 'Instantiate in Scene',
                        onClick: () => void instantiateAssetInScene(entry.relPath),
                      });
                    }
                    if (kind === 'prefab') {
                      items.push({
                        label: 'Open Prefab Isolation',
                        onClick: () => void openPrefabIsolation(entry.relPath),
                      });
                    }
                    if (kind === 'lushader') {
                      items.push({
                        label: 'Apply Shader to Selected',
                        disabled: selectedNodeIds.length === 0,
                        onClick: () => {
                          if (selectedNodeIds[0]) {
                            void applyShaderAssetToNode(entry.relPath, selectedNodeIds[0]);
                          }
                        },
                      });
                    }
                    if (isLu) {
                      items.push({
                        label: 'Edit in LuBench Studio',
                        onClick: () => void handleOpenInLuBench(entry),
                      });
                    }
                    if (!entry.isDir) {
                      items.push(
                        { type: 'separator' },
                        {
                          label: 'Delete',
                          danger: true,
                          onClick: () => {
                            void deleteProjectAsset(entry.relPath);
                            if (selectedAsset?.relPath === entry.relPath) setSelectedAsset(null);
                          },
                        }
                      );
                    }
                    setContextMenu({ x: e.clientX, y: e.clientY, items });
                  }}
                  title={`${entry.relPath} — Double-click or drag into Scene View`}
                >
                  {iconForKind(kind)}
                  <div className="asset-card-name">{entry.name}</div>
                  {isLu && <span className="asset-badge-lu">LuBench</span>}
                </div>
              );
            })}
          </div>

          {/* Selected Asset Action Footer */}
          {selectedAsset && !selectedAsset.isDir && selectedKind && (
            <div className="asset-footer-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <strong>{selectedAsset.name}</strong>
                <span className="chip">{selectedKind}</span>
                {selectedMeta && (
                  <span className="tree-tag" title="Stable .meta GUID">
                    GUID: {selectedMeta.guid.slice(0, 8)}…
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                {(selectedKind === 'luasset' ||
                  selectedKind === 'prefab' ||
                  selectedKind === 'lubench') && (
                  <button
                    className="icon-btn primary"
                    onClick={() => void instantiateAssetInScene(selectedAsset.relPath)}
                  >
                    <Plus size={12} />
                    <span>Spawn in Scene</span>
                  </button>
                )}
                {selectedKind === 'prefab' && (
                  <button
                    className="icon-btn"
                    onClick={() => void openPrefabIsolation(selectedAsset.relPath)}
                  >
                    <Package size={12} />
                    <span>Edit Prefab</span>
                  </button>
                )}
                {selectedKind === 'lushader' && (
                  <button
                    className="icon-btn primary"
                    onClick={() => handleActivateEntry(selectedAsset)}
                  >
                    <Sparkles size={12} />
                    <span>Apply to Selected</span>
                  </button>
                )}
                {isLuBenchEditable(selectedKind) && (
                  <button
                    className="icon-btn"
                    onClick={() => void handleOpenInLuBench(selectedAsset)}
                  >
                    <ExternalLink size={12} />
                    <span>Edit in LuBench</span>
                  </button>
                )}
                <button
                  className="icon-btn"
                  title="Delete Asset"
                  onClick={() => {
                    void deleteProjectAsset(selectedAsset.relPath);
                    setSelectedAsset(null);
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  );
};
