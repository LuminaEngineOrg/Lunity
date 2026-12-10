import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Maximize2,
  Pause,
  Play,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CursorMode } from '@lumina-engine/core';
import {
  mountLuminaRuntime,
  type AspectPresetId,
  type GameStatsSnapshot,
  type MountedRuntimeSession,
} from '../../core/playModeRuntime';
import { releaseAllNativeCursors } from '../../core/nativeCursor';
import { useEditorStore } from '../../store/useEditorStore';

const ASPECT_PRESETS: Array<{ id: AspectPresetId; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Free Aspect', ratio: null },
  { id: '16:9', label: '16:9 HD', ratio: 16 / 9 },
  { id: '16:10', label: '16:10', ratio: 16 / 10 },
  { id: '21:9', label: '21:9 Ultrawide', ratio: 21 / 9 },
  { id: '1080p', label: '1920×1080', ratio: 1920 / 1080 },
  { id: 'mobile-portrait', label: 'Mobile 9:16', ratio: 9 / 16 },
  { id: 'mobile-landscape', label: 'Mobile 16:9', ratio: 16 / 9 },
];

export const GameViewPanel: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<MountedRuntimeSession | null>(null);

  const scene = useEditorStore((s) => s.scene);
  const playState = useEditorStore((s) => s.playState);
  const timeScale = useEditorStore((s) => s.timeScale);
  const stepToken = useEditorStore((s) => s.playStepToken);
  const gameView = useEditorStore((s) => s.gameView);
  const activeProject = useEditorStore((s) => s.activeProject);
  const compiledScripts = useEditorStore((s) => s.compiledScripts);
  const physicsSettings = useEditorStore((s) => s.physicsSettings);
  const gameUiCanvas = useEditorStore((s) => s.gameUiCanvas);
  const log = useEditorStore((s) => s.log);

  const setGameViewPatch = useEditorStore((s) => s.setGameViewPatch);
  const startPlayMode = useEditorStore((s) => s.startPlayMode);
  const togglePausePlayMode = useEditorStore((s) => s.togglePausePlayMode);
  const stepPlayMode = useEditorStore((s) => s.stepPlayMode);
  const stopPlayMode = useEditorStore((s) => s.stopPlayMode);
  const setTimeScale = useEditorStore((s) => s.setTimeScale);

  const [stats, setStats] = useState<GameStatsSnapshot>({
    fps: 0,
    frameTimeMs: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    physicsBodies: 0,
    simTime: 0,
  });
  const [cursorMode, setCursorMode] = useState<CursorMode>('system');

  const playStateRef = useRef(playState);
  playStateRef.current = playState;
  const timeScaleRef = useRef(timeScale);
  timeScaleRef.current = timeScale;
  const gameUiCanvasRef = useRef(gameUiCanvas);
  gameUiCanvasRef.current = gameUiCanvas;

  // Sync playState transitions with native cursor capture/release & Canvas UI HUD
  useEffect(() => {
    sessionRef.current?.setPlayState(playState);
    if (playState === 'edit') {
      releaseAllNativeCursors();
      setCursorMode('system');
    } else if (playState === 'playing') {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== canvasRef.current) {
        active.blur?.();
      }
      canvasRef.current?.focus?.();
    }
  }, [playState]);

  // Live-sync .luui.json UI document into the Canvas UI renderer without remounting WebGL
  useEffect(() => {
    sessionRef.current?.setUiCanvasDoc(gameUiCanvas);
  }, [gameUiCanvas]);

  // Mount isolated LuminaEngine runtime canvas (3D + Canvas UI + Software Cursor)
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const w = Math.max(host.clientWidth, 120);
    const h = Math.max(host.clientHeight, 90);
    const gravity = physicsSettings.gravity ?? activeProject?.settings.gravity ?? [0, -9.81, 0];

    const session = mountLuminaRuntime(scene, canvas, {
      width: w,
      height: h,
      headless: false,
      gravity,
      scriptRegistry: compiledScripts,
      uiCanvasDoc: gameUiCanvasRef.current,
      isPlaying: () => playStateRef.current === 'playing',
      onUiEvent: (signal) => {
        log('info', `[Canvas UI] Emitted EventBus "${signal}"`, 'Lunity.UI');
        if (signal === 'ui:togglePause') {
          togglePausePlayMode();
        }
      },
      onHudAction: (action) => {
        if (action === 'restart') {
          stopPlayMode();
          window.setTimeout(() => startPlayMode(), 30);
        }
      },
      onCursorModeChange: (mode) => {
        setCursorMode(mode);
      },
      onLog: (level, msg) => log(level, msg, 'Lunity.Script'),
    });
    sessionRef.current = session;
    session.setPlayState(playStateRef.current);

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || !session.engine.renderer) return;
      const rw = Math.max(Math.floor(rect.width), 32);
      const rh = Math.max(Math.floor(rect.height), 32);
      session.engine.renderer.setSize(rw, rh);
    });
    resizeObserver.observe(host);

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;
    let frameCounter = 0;
    let statsTimer = performance.now();

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const rawDt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (playStateRef.current === 'playing') {
        const scaledDt = rawDt * Math.max(0, timeScaleRef.current);
        acc += scaledDt;
        const fixedStep = 1 / 60;
        let substeps = 0;
        while (acc >= fixedStep && substeps < 4) {
          session.stepFixed(fixedStep);
          acc -= fixedStep;
          substeps += 1;
        }
      }

      session.engine.renderer?.render(
        session.engine.activeScene?.threeScene,
        session.engine.renderer.camera
      );

      frameCounter += 1;
      if (now - statsTimer >= 250) {
        const elapsed = (now - statsTimer) / 1000;
        const fps = frameCounter / Math.max(elapsed, 0.001);
        setStats(session.getStats(fps, rawDt * 1000));
        frameCounter = 0;
        statsTimer = now;
      }
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      session.dispose();
      sessionRef.current = null;
    };
  }, [scene, activeProject, compiledScripts, physicsSettings]);

  // Execute single FixedUpdate frame when Step button is clicked
  useEffect(() => {
    if (stepToken > 0 && sessionRef.current) {
      sessionRef.current.stepFixed(1 / 60);
      sessionRef.current.engine.renderer?.render(
        sessionRef.current.engine.activeScene?.threeScene,
        sessionRef.current.engine.renderer.camera
      );
      setStats(sessionRef.current.getStats(60, 16.67));
    }
  }, [stepToken]);

  const aspectEntry =
    ASPECT_PRESETS.find((a) => a.id === gameView.aspectPreset) ?? ASPECT_PRESETS[0];

  const mainCam = scene.nodes.find((n) => n.camera?.isMain) ?? scene.nodes.find((n) => n.camera);

  return (
    <div className="scene-viewport-wrap">
      <div className="panel-toolbar scene-toolbar">
        <div className="scene-toolbar-group">
          <select
            className="select-compact"
            value={gameView.aspectPreset}
            onChange={(e) => setGameViewPatch({ aspectPreset: e.target.value as AspectPresetId })}
            title="Game View Aspect Ratio"
          >
            {ASPECT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <span className="tree-tag" title="Active Camera">
            Cam: {mainCam?.name ?? 'Default'}
          </span>

          {playState !== 'edit' && (
            <span className="tree-tag" title="Native Cursor Mode (Esc to toggle, Ctrl+Alt to exit)">
              Cursor: {cursorMode === 'locked' ? 'Captured' : cursorMode === 'ui' ? 'Canvas UI' : 'System'}
            </span>
          )}
        </div>

        <div className="scene-toolbar-group">
          {playState === 'edit' ? (
            <button className="icon-btn primary" onClick={startPlayMode} title="Play Game">
              <Play size={12} />
              <span>Play</span>
            </button>
          ) : (
            <>
              <button className="icon-btn primary" onClick={stopPlayMode} title="Stop Play Mode">
                <Square size={11} />
                <span>Stop</span>
              </button>
              <button
                className={`icon-btn ${playState === 'paused' ? 'primary' : ''}`}
                onClick={togglePausePlayMode}
                title="Pause / Resume"
              >
                <Pause size={12} />
              </button>
              <button className="icon-btn" onClick={stepPlayMode} title="Step 1 Fixed Frame">
                <SkipForward size={12} />
              </button>
            </>
          )}

          <select
            className="select-compact"
            value={timeScale}
            onChange={(e) => setTimeScale(Number(e.target.value))}
            title="Time Scale"
          >
            <option value={0.25}>0.25×</option>
            <option value={0.5}>0.5×</option>
            <option value={1}>1.0×</option>
            <option value={2}>2.0×</option>
          </select>

          <button
            className={`icon-btn ${gameView.maximizeOnPlay ? 'primary' : ''}`}
            onClick={() => setGameViewPatch({ maximizeOnPlay: !gameView.maximizeOnPlay })}
            title="Maximize on Play"
          >
            <Maximize2 size={12} />
          </button>

          <button
            className={`icon-btn ${gameView.muteAudio ? 'primary' : ''}`}
            onClick={() => setGameViewPatch({ muteAudio: !gameView.muteAudio })}
            title="Mute Audio"
          >
            {gameView.muteAudio ? <VolumeX size={12} /> : <Volume2 size={12} />}
          </button>

          <button
            className={`icon-btn ${gameView.showStats ? 'primary' : ''}`}
            onClick={() => setGameViewPatch({ showStats: !gameView.showStats })}
            title="Toggle Runtime Stats Overlay"
          >
            <Activity size={12} />
            <span>Stats</span>
          </button>
        </div>
      </div>

      <div className="game-stage-bg">
        <div
          ref={hostRef}
          className="game-aspect-frame"
          style={
            aspectEntry.ratio
              ? {
                  aspectRatio: `${aspectEntry.ratio}`,
                  maxWidth: '100%',
                  maxHeight: '100%',
                  height: aspectEntry.ratio >= 1 ? 'auto' : '100%',
                  width: aspectEntry.ratio >= 1 ? '100%' : 'auto',
                }
              : { width: '100%', height: '100%' }
          }
        >
          {/* Single unified WebGL + Canvas UI + Software Cursor viewport */}
          <canvas
            ref={canvasRef}
            className="scene-canvas"
            tabIndex={0}
            onMouseDown={() => {
              if (playStateRef.current === 'playing') {
                const active = document.activeElement as HTMLElement | null;
                if (active && active !== canvasRef.current) active.blur?.();
                canvasRef.current?.focus?.();
              }
            }}
          />

          {playState !== 'edit' && (
            <div className="game-play-badge">
              <span className="status-dot" />
              {playState === 'playing' ? `PLAYING · ${stats.simTime.toFixed(1)}s` : 'PAUSED'}
            </div>
          )}

          {gameView.showStats && (
            <div className="game-stats-overlay">
              <div><strong>LuminaEngine Runtime Stats</strong></div>
              <div>FPS: <strong>{stats.fps}</strong> ({stats.frameTimeMs} ms)</div>
              <div>Draw Calls: <strong>{stats.drawCalls}</strong> · Tris: <strong>{stats.triangles}</strong></div>
              <div>GPU Geos: {stats.geometries} · Textures: {stats.textures}</div>
              <div>Physics RigidBodies: <strong>{stats.physicsBodies}</strong></div>
              <div>Sim Time: {stats.simTime.toFixed(2)}s ({timeScale}×)</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
