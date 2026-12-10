import React, { useEffect } from 'react';
import { AiVisualScriptModal } from './components/AiVisualScriptModal';
import { AnimationModal } from './components/AnimationModal';
import { AudioMixerModal } from './components/AudioMixerModal';
import { BuildSettingsModal } from './components/BuildSettingsModal';
import { DockWorkspace } from './components/DockWorkspace';
import { EcosystemModal } from './components/EcosystemModal';
import { HelpDocsModal } from './components/HelpDocsModal';
import { InputEditorModal } from './components/InputEditorModal';
import { LightingModal } from './components/LightingModal';
import { LiveLinkModal } from './components/LiveLinkModal';
import { MenuBar } from './components/MenuBar';
import { PhysicsSettingsModal } from './components/PhysicsSettingsModal';
import { ProfilerModal } from './components/ProfilerModal';
import { ProjectHub } from './components/ProjectHub';
import { SettingsModal } from './components/SettingsModal';
import { StatusBar } from './components/StatusBar';
import { TerrainModal } from './components/TerrainModal';
import { UiDesignerModal } from './components/UiDesignerModal';
import { VfxEditorModal } from './components/VfxEditorModal';
import { releaseAllNativeCursors } from './core/nativeCursor';
import { initWindowSync, type SyncStoreLike } from './core/windowSync';
import { useEditorStore } from './store/useEditorStore';

export const App: React.FC = () => {
  const theme = useEditorStore((s) => s.settings.theme);
  const autoSaveEnabled = useEditorStore((s) => s.settings.autoSaveEnabled);
  const autoSaveIntervalSec = useEditorStore((s) => s.settings.autoSaveIntervalSec);
  const sceneDirty = useEditorStore((s) => s.sceneDirty);
  const activeProject = useEditorStore((s) => s.activeProject);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const saveActiveScene = useEditorStore((s) => s.saveActiveScene);
  const toggleMaximizePanel = useEditorStore((s) => s.toggleMaximizePanel);
  const setHubOpen = useEditorStore((s) => s.setHubOpen);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const createSceneNode = useEditorStore((s) => s.createSceneNode);
  const duplicateSelectedNodes = useEditorStore((s) => s.duplicateSelectedNodes);
  const deleteSelectedNodes = useEditorStore((s) => s.deleteSelectedNodes);
  const startPlayMode = useEditorStore((s) => s.startPlayMode);
  const stopPlayMode = useEditorStore((s) => s.stopPlayMode);

  useEffect(() => {
    const onErr = (ev: ErrorEvent) => {
      useEditorStore.getState().log('error', ev.message || 'Unhandled runtime error', 'Runtime.Error');
    };
    const onRej = (ev: PromiseRejectionEvent) => {
      useEditorStore.getState().log('error', String(ev.reason), 'Runtime.Promise');
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    return initWindowSync(useEditorStore as unknown as SyncStoreLike, 'main');
  }, []);

  // Suppress native browser right-click menu on IDE chrome (keep enabled inside text inputs)
  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (!inEditable) {
        e.preventDefault();
      }
    };
    window.addEventListener('contextmenu', onContext);
    return () => window.removeEventListener('contextmenu', onContext);
  }, []);

  useEffect(() => {
    if (!autoSaveEnabled || !activeProject) return;
    const ms = Math.max(15, autoSaveIntervalSec) * 1000;
    const timer = window.setInterval(() => {
      if (useEditorStore.getState().sceneDirty) {
        void useEditorStore.getState().saveActiveScene();
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [autoSaveEnabled, autoSaveIntervalSec, activeProject, sceneDirty]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const currentPlayState = useEditorStore.getState().playState;
      const ctrl = e.ctrlKey || e.metaKey;

      // While playing (or when game has captured cursor), ignore ALL editor UI shortcuts.
      // Only Ctrl+Alt releases capture and exits Play Mode.
      if (currentPlayState !== 'edit' || Boolean(document.pointerLockElement)) {
        if (ctrl && e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          releaseAllNativeCursors();
          if (currentPlayState !== 'edit') {
            stopPlayMode();
          }
          return;
        }
        // Prevent Space/Enter from triggering focused editor toolbar buttons while playing
        if (e.code === 'Space' || e.code === 'Enter') {
          const active = document.activeElement as HTMLElement | null;
          if (active && active.tagName === 'BUTTON') {
            active.blur();
            e.preventDefault();
          }
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (ctrl && e.key.toLowerCase() === 'z') {
        if (inInput) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'y') {
        if (inInput) return;
        e.preventDefault();
        redo();
        return;
      }

      if (ctrl && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActiveScene();
        return;
      }

      if (ctrl && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setHubOpen(true);
        return;
      }

      if (ctrl && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createSceneNode('empty');
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (useEditorStore.getState().playState === 'edit') startPlayMode();
        else stopPlayMode();
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'd' && !inInput) {
        e.preventDefault();
        duplicateSelectedNodes();
        return;
      }

      if (ctrl && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }

      if (e.shiftKey && e.code === 'Space' && !inInput) {
        e.preventDefault();
        toggleMaximizePanel();
        return;
      }

      if (e.key === 'Delete' && !inInput) {
        e.preventDefault();
        deleteSelectedNodes();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    saveActiveScene,
    toggleMaximizePanel,
    setHubOpen,
    setSettingsOpen,
    createSceneNode,
    duplicateSelectedNodes,
    deleteSelectedNodes,
    startPlayMode,
    stopPlayMode,
  ]);

  return (
    <div className="lunity-shell">
      <MenuBar />
      <DockWorkspace />
      <StatusBar />
      <ProjectHub />
      <SettingsModal />
      <LiveLinkModal />
      <PhysicsSettingsModal />
      <LightingModal />
      <InputEditorModal />
      <AnimationModal />
      <AudioMixerModal />
      <VfxEditorModal />
      <TerrainModal />
      <UiDesignerModal />
      <AiVisualScriptModal />
      <ProfilerModal />
      <BuildSettingsModal />
      <EcosystemModal />
      <HelpDocsModal />
    </div>
  );
};

export default App;
