import React, { useEffect, useRef, useState } from 'react';
import { Flame, Pause, Play, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  sampleVfxColorHex,
  sampleVfxSize,
  VFX_PRESETS,
  type EmitterShape,
  type VfxEmitterConfig,
  type VfxPresetId,
} from '../core/vfxStudio';
import { useEditorStore } from '../store/useEditorStore';

interface PreviewParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

export const VfxEditorModal: React.FC = () => {
  const open = useEditorStore((s) => s.vfxModalOpen);
  const setVfxModalOpen = useEditorStore((s) => s.setVfxModalOpen);
  const spawnVfxNode = useEditorStore((s) => s.spawnVfxNode);

  const [config, setConfig] = useState<VfxEmitterConfig>(() => ({ ...VFX_PRESETS.fire }));
  const [playing, setPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<PreviewParticle[]>([]);
  const cfgRef = useRef(config);
  cfgRef.current = config;

  const spawnBurst = (count: number) => {
    const c = cfgRef.current;
    for (let i = 0; i < count; i++) {
      if (particlesRef.current.length >= c.maxParticles) break;
      const angle =
        c.shape === 'sphere'
          ? Math.random() * Math.PI * 2
          : -Math.PI / 2 + (Math.random() - 0.5) * (c.shape === 'cone' ? 0.75 : 0.25);
      const spd = c.speed * (0.65 + Math.random() * 0.7) * 28;
      const spreadX = c.shape === 'box' ? (Math.random() - 0.5) * 90 : 0;
      particlesRef.current.push({
        x: 150 + spreadX,
        y: 175,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        age: 0,
        maxAge: c.lifetime * (0.75 + Math.random() * 0.45),
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = performance.now();
    let emitAcc = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const dt = Math.min(0.05, (now - last) / 1000) * (playing ? speedMult : 0);
      last = now;
      const c = cfgRef.current;

      if (dt > 0) {
        emitAcc += c.rate * dt;
        const toSpawn = Math.floor(emitAcc);
        if (toSpawn > 0) {
          emitAcc -= toSpawn;
          spawnBurst(toSpawn);
        }
        const nextList: PreviewParticle[] = [];
        for (const p of particlesRef.current) {
          p.age += dt;
          if (p.age >= p.maxAge) continue;
          p.vy -= c.gravity * 14 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          nextList.push(p);
        }
        particlesRef.current = nextList;
      }

      ctx.fillStyle = '#0d1016';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (const p of particlesRef.current) {
        const t = Math.min(1, p.age / Math.max(0.01, p.maxAge));
        const radius = Math.max(1.5, sampleVfxSize(c, t) * 10);
        ctx.fillStyle = sampleVfxColorHex(c, t);
        ctx.globalAlpha = Math.max(0.08, 1 - t * 0.85);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, playing, speedMult]);

  if (!open) return null;

  const gradientCss = `linear-gradient(90deg, ${config.colorGradient
    .map((s) => `${s.color} ${Math.round(s.time * 100)}%`)
    .join(', ')})`;

  return (
    <div className="modal-backdrop" onClick={() => setVfxModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(780px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flame size={16} style={{ color: '#f97316' }} />
            <strong>VFX &amp; Particle System Editor (THREE.InstancedMesh · 1 Draw Call)</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="icon-btn primary"
              onClick={() => {
                spawnVfxNode(config);
                setVfxModalOpen(false);
              }}
            >
              <Plus size={12} />
              <span>Spawn in Scene</span>
            </button>
            <button className="icon-btn" onClick={() => setVfxModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 14, padding: 16 }}>
          {/* Left: Live Particle Preview */}
          <div>
            <canvas
              ref={canvasRef}
              width={300}
              height={220}
              style={{
                width: '100%',
                borderRadius: 8,
                border: '1px solid var(--border-strong)',
                display: 'block',
              }}
            />
            <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
              <button className="icon-btn primary" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  particlesRef.current = [];
                }}
              >
                <RotateCcw size={12} />
                <span>Restart</span>
              </button>
              <button className="icon-btn" onClick={() => spawnBurst(35)}>
                <Sparkles size={12} />
                <span>Burst</span>
              </button>
              <select
                className="select-compact"
                value={speedMult}
                onChange={(e) => setSpeedMult(Number(e.target.value))}
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1.0×</option>
                <option value={2}>2.0×</option>
              </select>
            </div>

            <div className="inspector-section" style={{ marginTop: 10, marginBottom: 0 }}>
              <div className="inspector-section-title">Presets</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(Object.keys(VFX_PRESETS) as VfxPresetId[]).map((p) => (
                  <button
                    key={p}
                    className={`icon-btn ${config.preset === p ? 'primary' : ''}`}
                    onClick={() => {
                      particlesRef.current = [];
                      setConfig({ ...VFX_PRESETS[p] });
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Emitter Controls, Size Curve & Color Gradient */}
          <div>
            <div className="inspector-section">
              <div className="inspector-section-title">Emitter Settings</div>
              <div className="prop-row">
                <span>Name</span>
                <input
                  className="field-input"
                  style={{ width: 170 }}
                  value={config.name}
                  onChange={(e) => setConfig({ ...config, name: e.target.value })}
                />
              </div>
              <div className="prop-row">
                <span>Shape</span>
                <select
                  className="select-compact"
                  value={config.shape}
                  onChange={(e) => setConfig({ ...config, shape: e.target.value as EmitterShape })}
                >
                  <option value="point">Point</option>
                  <option value="sphere">Sphere</option>
                  <option value="cone">Cone</option>
                  <option value="box">Box</option>
                </select>
              </div>
              <div className="prop-row">
                <span>Emit Rate ({config.rate}/s)</span>
                <input
                  type="range"
                  min={5}
                  max={180}
                  value={config.rate}
                  onChange={(e) => setConfig({ ...config, rate: Number(e.target.value) })}
                />
              </div>
              <div className="prop-row">
                <span>Lifetime ({config.lifetime.toFixed(1)}s)</span>
                <input
                  type="range"
                  min={0.2}
                  max={4.0}
                  step={0.1}
                  value={config.lifetime}
                  onChange={(e) => setConfig({ ...config, lifetime: Number(e.target.value) })}
                />
              </div>
              <div className="prop-row">
                <span>Speed ({config.speed.toFixed(1)})</span>
                <input
                  type="range"
                  min={0.2}
                  max={10}
                  step={0.2}
                  value={config.speed}
                  onChange={(e) => setConfig({ ...config, speed: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="inspector-section" style={{ marginBottom: 0 }}>
              <div className="inspector-section-title">Color Gradient over Lifetime</div>
              <div
                style={{
                  height: 18,
                  borderRadius: 4,
                  background: gradientCss,
                  border: '1px solid var(--border-strong)',
                  marginBottom: 8,
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                {config.colorGradient.map((stop, idx) => (
                  <label key={idx} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10 }}>
                    <span>{Math.round(stop.time * 100)}%</span>
                    <input
                      type="color"
                      value={stop.color}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          colorGradient: config.colorGradient.map((s, i) =>
                            i === idx ? { ...s, color: e.target.value } : s
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
