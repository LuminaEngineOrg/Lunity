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
import {
  mountLuminaRuntime,
  type AspectPresetId,
  type GameStatsSnapshot,
  type MountedRuntimeSession,
  type RuntimeHudState,
} from '../../core/playModeRuntime';
import { computeWidgetAnchorStyle } from '../../core/uiCanvasSystem';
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
  const [runtimeHud, setRuntimeHud] = useState<RuntimeHudState>({});

  const playStateRef = useRef(playState);
  playStateRef.current = playState;
  const timeScaleRef = useRef(timeScale);
  timeScaleRef.current = timeScale;

  // Reset live runtime HUD when returning to Edit mode; blur toolbar buttons when entering Play mode
  useEffect(() => {
    if (playState === 'edit') {
      setRuntimeHud({});
      try {
        if (document.pointerLockElement) document.exitPointerLock();
      } catch {
        // Ignore
      }
    } else if (playState === 'playing') {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== canvasRef.current) {
        active.blur?.();
      }
      canvasRef.current?.focus?.();
    }
  }, [playState]);

  // Mount isolated LuminaEngine runtime canvas whenever scene changes in edit mode or Play starts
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
      isPlaying: () => playStateRef.current === 'playing',
      onHudUpdate: (patch) => setRuntimeHud((prev) => ({ ...prev, ...patch })),
      onLog: (level, msg) => log(level, msg, 'Lunity.Script'),
    });
    sessionRef.current = session;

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

          {/* Live Runtime Gameplay HUD (FPS Crosshair, HP, Ammo, Wave, Damage Vignette) */}
          {playState !== 'edit' && runtimeHud.active && (
            <>
              {(runtimeHud.damageFlash ?? 0) > 0.01 && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    zIndex: 11,
                    opacity: Math.min(1, runtimeHud.damageFlash ?? 0),
                    background:
                      'radial-gradient(circle at center, transparent 48%, rgba(220,38,38,0.72) 100%)',
                  }}
                />
              )}

              {runtimeHud.showCrosshair && (
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    pointerEvents: 'none',
                    zIndex: 13,
                    width: 22,
                    height: 22,
                  }}
                >
                  <div style={{ position: 'absolute', left: 10, top: 0, width: 2, height: 7, background: '#f8fafc', boxShadow: '0 0 3px #000' }} />
                  <div style={{ position: 'absolute', left: 10, bottom: 0, width: 2, height: 7, background: '#f8fafc', boxShadow: '0 0 3px #000' }} />
                  <div style={{ position: 'absolute', top: 10, left: 0, width: 7, height: 2, background: '#f8fafc', boxShadow: '0 0 3px #000' }} />
                  <div style={{ position: 'absolute', top: 10, right: 0, width: 7, height: 2, background: '#f8fafc', boxShadow: '0 0 3px #000' }} />
                  <div style={{ position: 'absolute', left: 10, top: 10, width: 2, height: 2, background: '#ef4444' }} />
                  {runtimeHud.hitmarker && runtimeHud.hitmarker !== 'none' && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: -2,
                        border: `2px solid ${runtimeHud.hitmarker === 'head' ? '#facc15' : '#ef4444'}`,
                        transform: 'rotate(45deg)',
                        borderRadius: 2,
                      }}
                    />
                  )}
                </div>
              )}

              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  bottom: 12,
                  zIndex: 12,
                  pointerEvents: 'none',
                  background: 'rgba(11,16,28,0.85)',
                  border: '1px solid rgba(148,163,184,0.3)',
                  borderRadius: 8,
                  padding: '7px 10px',
                  minWidth: 160,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                  <span style={{ color: '#94a3b8' }}>HP</span>
                  <span style={{ color: '#f8fafc' }}>{Math.ceil(runtimeHud.hp ?? 100)} / {runtimeHud.maxHp ?? 100}</span>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.max(0, Math.min(100, ((runtimeHud.hp ?? 100) / Math.max(1, runtimeHud.maxHp ?? 100)) * 100))}%`,
                      background: (runtimeHud.hp ?? 100) > 40 ? '#22c55e' : '#ef4444',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  position: 'absolute',
                  right: 12,
                  bottom: 12,
                  zIndex: 12,
                  pointerEvents: 'none',
                  background: 'rgba(11,16,28,0.85)',
                  border: '1px solid rgba(148,163,184,0.3)',
                  borderRadius: 8,
                  padding: '7px 12px',
                  textAlign: 'right',
                }}
              >
                <div style={{ fontSize: 10, color: '#38bdf8', fontWeight: 700 }}>9mm PISTOL</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: runtimeHud.reloading ? '#facc15' : '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                  {runtimeHud.reloading ? 'RELOADING...' : `${runtimeHud.ammo ?? 12} / ∞`}
                </div>
              </div>

              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  top: 38,
                  zIndex: 12,
                  pointerEvents: 'none',
                  display: 'flex',
                  gap: 12,
                  background: 'rgba(11,16,28,0.82)',
                  border: '1px solid rgba(148,163,184,0.28)',
                  borderRadius: 8,
                  padding: '5px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                <span>Wave: <strong style={{ color: '#38bdf8' }}>{runtimeHud.wave ?? 1}</strong></span>
                <span>Kills: <strong style={{ color: '#ef4444' }}>{runtimeHud.kills ?? 0}</strong></span>
                <span>Score: <strong style={{ color: '#facc15' }}>{runtimeHud.score ?? 0}</strong></span>
              </div>

              {runtimeHud.toast && (
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: 44,
                    transform: 'translateX(-50%)',
                    zIndex: 14,
                    pointerEvents: 'none',
                    background: 'rgba(15,23,42,0.92)',
                    border: '1px solid #ef4444',
                    borderRadius: 999,
                    padding: '4px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#fff',
                  }}
                >
                  {runtimeHud.toast}
                </div>
              )}

              {runtimeHud.hint && (
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: 12,
                    transform: 'translateX(-50%)',
                    zIndex: 12,
                    pointerEvents: 'none',
                    background: 'rgba(9,13,24,0.78)',
                    border: '1px solid rgba(148,163,184,0.25)',
                    borderRadius: 999,
                    padding: '3px 10px',
                    fontSize: 10,
                    color: '#cbd5e1',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {runtimeHud.hint}
                </div>
              )}

              {runtimeHud.gameOver && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 20,
                    background: 'rgba(10,12,20,0.84)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    color: '#fff',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#ef4444' }}>YOU DIED</div>
                  <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                    Wave {runtimeHud.wave ?? 1} · Kills: {runtimeHud.kills ?? 0} · Score: {runtimeHud.score ?? 0}
                  </div>
                  <button className="icon-btn primary" onClick={() => { stopPlayMode(); setTimeout(startPlayMode, 30); }}>
                    Restart Play Mode
                  </button>
                </div>
              )}
            </>
          )}

          {/* Live Stage 15 Game UI / HUD Overlay */}
          {gameUiCanvas.showInGameView &&
            gameUiCanvas.widgets
              .filter((w) => w.visible)
              .map((w) => {
                const style = computeWidgetAnchorStyle(w) as React.CSSProperties;
                return (
                  <div
                    key={w.id}
                    style={{
                      ...style,
                      zIndex: 10,
                      borderRadius: 5,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: w.kind === 'progressbar' ? 'rgba(15,23,42,0.82)' : w.bgColor,
                      color: w.textColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: w.kind === 'button' ? 'pointer' : 'default',
                      overflow: 'hidden',
                    }}
                    onClick={() => {
                      if (w.kind === 'button') {
                        log('info', `[Game HUD] Emitted EventBus "${w.eventBinding}"`, 'Lunity.UI');
                        if (w.eventBinding === 'ui:togglePause') togglePausePlayMode();
                      }
                    }}
                  >
                    {w.kind === 'progressbar' ? (
                      <>
                        <div
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            bottom: 0,
                            width: `${Math.max(0, Math.min(100, w.value))}%`,
                            background: w.bgColor,
                          }}
                        />
                        <span style={{ position: 'relative', zIndex: 2 }}>{w.text}</span>
                      </>
                    ) : w.kind === 'speedometer' ? (
                      <div style={{ textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                        <div style={{ fontSize: 15, lineHeight: 1.1 }}>{w.value}</div>
                        <div style={{ fontSize: 9, opacity: 0.7 }}>{w.text}</div>
                      </div>
                    ) : (
                      <span>{w.text || w.name}</span>
                    )}
                  </div>
                );
              })}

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
