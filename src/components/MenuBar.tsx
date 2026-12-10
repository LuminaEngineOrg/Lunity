import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  FolderOpen,
  LayoutGrid,
  Moon,
  Pause,
  Play,
  PlugZap,
  Redo2,
  Save,
  Settings,
  SkipForward,
  Square,
  Sun,
  Undo2,
} from 'lucide-react';
import { ALL_DOCK_PANELS } from '../core/dockLayout';
import { isTauriRuntime, ProjectFS } from '../core/projectFs';
import type { LanguageCode, LayoutPresetId } from '../core/types';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';

type MenuKey = 'file' | 'edit' | 'assets' | 'gameObject' | 'component' | 'window' | 'build';

export const MenuBar: React.FC = () => {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const settings = useEditorStore((s) => s.settings);
  const history = useEditorStore((s) => s.history);
  const activeProject = useEditorStore((s) => s.activeProject);
  const sceneDirty = useEditorStore((s) => s.sceneDirty);
  const layoutPreset = useEditorStore((s) => s.layoutPreset);
  const liveLinkStatus = useEditorStore((s) => s.liveLinkStatus);
  const playState = useEditorStore((s) => s.playState);
  const keepPlayModeChanges = useEditorStore((s) => s.keepPlayModeChanges);
  const detachedPanels = useEditorStore((s) => s.detachedPanels);
  const floatingPanels = useEditorStore((s) => s.floatingPanels);

  const setTheme = useEditorStore((s) => s.setTheme);
  const setLiveLinkModalOpen = useEditorStore((s) => s.setLiveLinkModalOpen);
  const setPhysicsModalOpen = useEditorStore((s) => s.setPhysicsModalOpen);
  const setLightingModalOpen = useEditorStore((s) => s.setLightingModalOpen);
  const setInputModalOpen = useEditorStore((s) => s.setInputModalOpen);
  const setAnimationModalOpen = useEditorStore((s) => s.setAnimationModalOpen);
  const setAudioModalOpen = useEditorStore((s) => s.setAudioModalOpen);
  const setVfxModalOpen = useEditorStore((s) => s.setVfxModalOpen);
  const setTerrainModalOpen = useEditorStore((s) => s.setTerrainModalOpen);
  const setUiDesignerModalOpen = useEditorStore((s) => s.setUiDesignerModalOpen);
  const setAiModalOpen = useEditorStore((s) => s.setAiModalOpen);
  const setProfilerModalOpen = useEditorStore((s) => s.setProfilerModalOpen);
  const setBuildModalOpen = useEditorStore((s) => s.setBuildModalOpen);
  const setEcosystemModalOpen = useEditorStore((s) => s.setEcosystemModalOpen);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);
  const startPlayMode = useEditorStore((s) => s.startPlayMode);
  const stopPlayMode = useEditorStore((s) => s.stopPlayMode);
  const togglePausePlayMode = useEditorStore((s) => s.togglePausePlayMode);
  const stepPlayMode = useEditorStore((s) => s.stepPlayMode);
  const setKeepPlayModeChanges = useEditorStore((s) => s.setKeepPlayModeChanges);
  const setLanguage = useEditorStore((s) => s.setLanguage);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const setHubOpen = useEditorStore((s) => s.setHubOpen);
  const applyLayoutPreset = useEditorStore((s) => s.applyLayoutPreset);
  const openDockPanel = useEditorStore((s) => s.openDockPanel);
  const redockAllPanels = useEditorStore((s) => s.redockAllPanels);
  const saveActiveScene = useEditorStore((s) => s.saveActiveScene);
  const refreshProjectTree = useEditorStore((s) => s.refreshProjectTree);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);
  const deleteSelectedNodes = useEditorStore((s) => s.deleteSelectedNodes);
  const addComponentToSelected = useEditorStore((s) => s.addComponentToSelected);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const openProject = useEditorStore((s) => s.openProject);
  const log = useEditorStore((s) => s.log);

  const t = getTranslations(settings.language);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const runAndClose = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  const handleOpenFolder = async () => {
    setOpenMenu(null);
    if (!isTauriRuntime()) {
      setHubOpen(true);
      return;
    }
    try {
      const folder = await ProjectFS.pickFolder('Open Lunity Project Folder');
      if (folder) {
        await openProject(folder);
      }
    } catch (err) {
      log('error', String(err), 'Lunity.Project');
    }
  };

  const handleLaunchLuBench = async () => {
    setOpenMenu(null);
    try {
      await ProjectFS.launchLuBench(settings.lubenchPath);
      log('info', 'Launched LuBench Studio', 'Lunity.LuBench');
    } catch (err) {
      log('warn', String(err), 'Lunity.LuBench');
      setSettingsOpen(true);
    }
  };

  const menuDefs: Array<{ key: MenuKey; label: string }> = [
    { key: 'file', label: t.menus.file },
    { key: 'edit', label: t.menus.edit },
    { key: 'assets', label: t.menus.assets },
    { key: 'gameObject', label: t.menus.gameObject },
    { key: 'component', label: t.menus.component },
    { key: 'window', label: t.menus.window },
    { key: 'build', label: t.menus.build },
  ];

  const renderDropdown = (key: MenuKey) => {
    switch (key) {
      case 'file':
        return (
          <>
            <button className="menu-item" onClick={() => runAndClose(() => setHubOpen(true))}>
              <span>{t.actions.projectHub}</span>
              <span className="menu-shortcut">Ctrl+Shift+H</span>
            </button>
            <button className="menu-item" onClick={handleOpenFolder}>
              <span>{t.actions.openProject}</span>
              <span className="menu-shortcut">Ctrl+O</span>
            </button>
            <div className="menu-sep" />
            <button
              className="menu-item"
              disabled={!activeProject}
              onClick={() => runAndClose(() => void saveActiveScene())}
            >
              <span>{t.actions.saveScene}</span>
              <span className="menu-shortcut">Ctrl+S</span>
            </button>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => runAndClose(() => setSettingsOpen(true))}>
              <span>{t.actions.settings}</span>
              <span className="menu-shortcut">Ctrl+,</span>
            </button>
          </>
        );
      case 'edit':
        return (
          <>
            <button
              className="menu-item"
              disabled={!history.canUndo}
              onClick={() => runAndClose(undo)}
            >
              <span>
                {t.actions.undo}
                {history.undoLabel ? ` (${history.undoLabel})` : ''}
              </span>
              <span className="menu-shortcut">Ctrl+Z</span>
            </button>
            <button
              className="menu-item"
              disabled={!history.canRedo}
              onClick={() => runAndClose(redo)}
            >
              <span>
                {t.actions.redo}
                {history.redoLabel ? ` (${history.redoLabel})` : ''}
              </span>
              <span className="menu-shortcut">Ctrl+Shift+Z</span>
            </button>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => runAndClose(deleteSelectedNodes)}>
              <span>{t.actions.delete}</span>
              <span className="menu-shortcut">Del</span>
            </button>
          </>
        );
      case 'assets':
        return (
          <>
            <button
              className="menu-item"
              onClick={() =>
                runAndClose(() =>
                  log(
                    'info',
                    'LuBench direct asset importer (.luasset / .luprefab / .lushader) unlocks in Stage 3 (v0.4).',
                    'Lunity.Assets'
                  )
                )
              }
            >
              <span>{t.actions.importLuBench}</span>
            </button>
            <button className="menu-item" onClick={handleLaunchLuBench}>
              <span>{t.actions.openInLuBench}</span>
            </button>
            <div className="menu-sep" />
            <button
              className="menu-item"
              disabled={!activeProject}
              onClick={() => runAndClose(() => void refreshProjectTree())}
            >
              <span>{t.actions.refreshAssets}</span>
              <span className="menu-shortcut">Ctrl+R</span>
            </button>
          </>
        );
      case 'gameObject':
        return (
          <>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => createSceneNode('empty'))}
            >
              <span>{t.actions.createEmpty}</span>
              <span className="menu-shortcut">Ctrl+Shift+N</span>
            </button>
            <div className="menu-sep" />
            <button
              className="menu-item"
              onClick={() => runAndClose(() => createSceneNode('box'))}
            >
              <span>{t.actions.createCube}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => createSceneNode('sphere'))}
            >
              <span>{t.actions.createSphere}</span>
            </button>
            <div className="menu-sep" />
            <button
              className="menu-item"
              onClick={() => runAndClose(() => createSceneNode('light'))}
            >
              <span>{t.actions.createLight}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => createSceneNode('camera'))}
            >
              <span>{t.actions.createCamera}</span>
            </button>
          </>
        );
      case 'component':
        return (
          <>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => addComponentToSelected('BoxCollider'))}
            >
              <span>{t.actions.addBoxCollider}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => addComponentToSelected('RigidBody'))}
            >
              <span>{t.actions.addRigidBody}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => addComponentToSelected('CameraComponent'))}
            >
              <span>{t.actions.addCamera}</span>
            </button>
            <div className="menu-sep" />
            <button
              className="menu-item"
              onClick={() => runAndClose(() => addComponentToSelected('Joint'))}
            >
              <span>Physics → Joint (Hinge / Wheel / Spring)</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setPhysicsModalOpen(true))}
            >
              <span>Physics Settings &amp; Collision Matrix...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setLightingModalOpen(true))}
            >
              <span>Lighting, Environment &amp; Post-Processing...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setInputModalOpen(true))}
            >
              <span>Input Action Editor &amp; TouchControls...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setAnimationModalOpen(true))}
            >
              <span>Animation Timeline &amp; State Machine...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setAudioModalOpen(true))}
            >
              <span>Audio Mixer &amp; Procedural Sound Lab...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setVfxModalOpen(true))}
            >
              <span>VFX &amp; Particle System Editor...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setTerrainModalOpen(true))}
            >
              <span>Terrain Sculptor &amp; 3D Splines...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setUiDesignerModalOpen(true))}
            >
              <span>Game UI Canvas / HUD Designer...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setAiModalOpen(true))}
            >
              <span>AI NavMesh Baker &amp; Visual Scripting...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setProfilerModalOpen(true))}
            >
              <span>Performance Profiler &amp; Multi-Scene...</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setEcosystemModalOpen(true))}
            >
              <span>Plugins, AI MCP Server &amp; Project Health...</span>
            </button>
          </>
        );
      case 'window':
        return (
          <>
            <div className="menu-section-label">Panels</div>
            {ALL_DOCK_PANELS.map((panelId) => {
              const isDetached =
                detachedPanels.includes(panelId) ||
                floatingPanels.some((f) => f.panelId === panelId);
              return (
                <button
                  key={panelId}
                  className="menu-item"
                  onClick={() => runAndClose(() => openDockPanel(panelId))}
                >
                  <span>{t.panels[panelId]}</span>
                  {isDetached && (
                    <span className="menu-shortcut">
                      {settings.language === 'ru' ? 'Отдельное окно' : 'Detached'}
                    </span>
                  )}
                </button>
              );
            })}
            {(detachedPanels.length > 0 || floatingPanels.length > 0) && (
              <>
                <div className="menu-sep" />
                <button
                  className="menu-item"
                  onClick={() => runAndClose(() => redockAllPanels())}
                >
                  <span>
                    {settings.language === 'ru'
                      ? 'Вернуть все вынесенные панели'
                      : 'Dock All Detached Panels'}
                  </span>
                </button>
              </>
            )}
            <div className="menu-sep" />
            <div className="menu-section-label">{t.actions.layouts}</div>
            {(['default', '2x3', 'wide', 'tall'] as LayoutPresetId[]).map((preset) => (
              <button
                key={preset}
                className="menu-item"
                onClick={() => runAndClose(() => applyLayoutPreset(preset))}
              >
                <span>
                  {preset === layoutPreset ? '● ' : ''}
                  {t.presets[preset]}
                </span>
              </button>
            ))}
          </>
        );
      case 'build':
        return (
          <>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setBuildModalOpen(true))}
            >
              <span>Build Settings (Web / Desktop / Mobile)...</span>
              <span className="menu-shortcut">Ctrl+Shift+B</span>
            </button>
            <button
              className="menu-item"
              onClick={() => runAndClose(() => setBuildModalOpen(true))}
            >
              <span>Export Autonomous HTML5 / PWA Game</span>
            </button>
          </>
        );
    }
  };

  return (
    <header className={`menubar ${playState !== 'edit' ? 'playmode-tint' : ''}`} ref={barRef}>
      <div className="menubar-left">
        <button
          className="brand-pill"
          onClick={() => setHubOpen(true)}
          title={t.actions.projectHub}
        >
          <Box size={14} />
          <span>Lunity</span>
          <span className="brand-version">v0.23</span>
        </button>

        {menuDefs.map((m) => (
          <div className="menu-trigger-wrap" key={m.key}>
            <button
              className={`menu-btn ${openMenu === m.key ? 'active' : ''}`}
              onClick={() => setOpenMenu(openMenu === m.key ? null : m.key)}
              onMouseEnter={() => {
                if (openMenu) setOpenMenu(m.key);
              }}
            >
              {m.label}
            </button>
            {openMenu === m.key && (
              <div className="menu-dropdown">{renderDropdown(m.key)}</div>
            )}
          </div>
        ))}
      </div>

      <div className="menubar-center">
        <div className="play-controls-pill">
          {playState === 'edit' ? (
            <button className="icon-btn primary" onClick={startPlayMode} title="Play (Ctrl+P)">
              <Play size={12} />
            </button>
          ) : (
            <button className="icon-btn primary" onClick={stopPlayMode} title="Stop Play Mode (Ctrl+Alt)">
              <Square size={11} />
            </button>
          )}
          <button
            className={`icon-btn ${playState === 'paused' ? 'primary' : ''}`}
            disabled={playState === 'edit'}
            onClick={togglePausePlayMode}
            title="Pause / Resume"
          >
            <Pause size={12} />
          </button>
          <button className="icon-btn" onClick={stepPlayMode} title="Step 1 FixedUpdate Frame">
            <SkipForward size={12} />
          </button>
          {playState !== 'edit' && (
            <button
              className={`icon-btn ${keepPlayModeChanges ? 'primary' : ''}`}
              onClick={() => setKeepPlayModeChanges(!keepPlayModeChanges)}
              title="Keep edits made during Play Mode after stopping"
            >
              <span>Keep Edits</span>
            </button>
          )}
        </div>

        <button
          className="icon-btn"
          disabled={!history.canUndo}
          onClick={undo}
          title={history.undoLabel ? `${t.actions.undo}: ${history.undoLabel}` : t.actions.undo}
        >
          <Undo2 size={13} />
        </button>
        <button
          className="icon-btn"
          disabled={!history.canRedo}
          onClick={redo}
          title={history.redoLabel ? `${t.actions.redo}: ${history.redoLabel}` : t.actions.redo}
        >
          <Redo2 size={13} />
        </button>
        <button
          className={`icon-btn ${sceneDirty ? 'primary' : ''}`}
          disabled={!activeProject}
          onClick={() => void saveActiveScene()}
          title={t.actions.saveScene}
        >
          <Save size={13} />
          <span>{sceneDirty ? '*' : ''}</span>
        </button>
        <button
          className="icon-btn"
          onClick={() => setHubOpen(true)}
          title={t.actions.projectHub}
        >
          <FolderOpen size={13} />
          <span>{activeProject ? activeProject.name : t.actions.projectHub}</span>
        </button>
      </div>

      <div className="menubar-right">
        <button
          className={`icon-btn ${liveLinkStatus === 'connected' ? 'primary' : ''}`}
          onClick={() => setLiveLinkModalOpen(true)}
          title="LuBench Live Link (ws://127.0.0.1:47822)"
        >
          <PlugZap size={13} />
          <span>Live Link</span>
        </button>

        <LayoutGrid size={13} style={{ color: 'var(--text-muted)' }} />
        <select
          className="select-compact"
          value={layoutPreset}
          onChange={(e) => applyLayoutPreset(e.target.value as LayoutPresetId)}
          title={t.actions.layouts}
        >
          {(['default', '2x3', 'wide', 'tall'] as LayoutPresetId[]).map((preset) => (
            <option key={preset} value={preset}>
              {t.presets[preset]}
            </option>
          ))}
        </select>

        <select
          className="select-compact"
          value={settings.language}
          onChange={(e) => setLanguage(e.target.value as LanguageCode)}
          title={t.settingsModal.language}
        >
          <option value="en">EN</option>
          <option value="ru">RU</option>
          <option value="de">DE</option>
        </select>

        <button
          className="icon-btn"
          onClick={() => setTheme(settings.theme === 'dark' ? 'light' : 'dark')}
          title={t.settingsModal.theme}
        >
          {settings.theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>

        <button
          className="icon-btn"
          onClick={() => setHelpModalOpen(true)}
          title="Keyboard & Viewport Shortcuts"
        >
          <BookOpen size={13} />
        </button>

        <button
          className="icon-btn"
          onClick={() => setSettingsOpen(true)}
          title={t.actions.settings}
        >
          <Settings size={13} />
        </button>
      </div>
    </header>
  );
};
