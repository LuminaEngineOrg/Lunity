import React, { useEffect, useRef, useState } from 'react';
import { Mountain, Plus, Route, Trees, X } from 'lucide-react';
import {
  buildSplineRoadNode,
  buildTerrainSceneNode,
  generateProceduralHeights,
  scatterFoliageNodes,
  sculptHeightfield,
  type TerrainBrushMode,
} from '../core/terrainTools';
import { useEditorStore } from '../store/useEditorStore';

export const TerrainModal: React.FC = () => {
  const open = useEditorStore((s) => s.terrainModalOpen);
  const setTerrainModalOpen = useEditorStore((s) => s.setTerrainModalOpen);
  const appendSceneNodes = useEditorStore((s) => s.appendSceneNodes);

  const segments = 24;
  const [heights, setHeights] = useState<number[]>(() =>
    generateProceduralHeights(segments, 3.2, 0.14, 42)
  );
  const [brushMode, setBrushMode] = useState<TerrainBrushMode>('raise');
  const [brushRadius, setBrushRadius] = useState(3.5);
  const [terrainSize, setTerrainSize] = useState(40);
  const [terrainColor, setTerrainColor] = useState('#3f6212');
  const [foliageCount, setFoliageCount] = useState(12);
  const [painting, setPainting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const cols = segments + 1;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / cols;
    let minH = Infinity;
    let maxH = -Infinity;
    for (const h of heights) {
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
    const span = Math.max(0.01, maxH - minH);

    for (let gz = 0; gz < cols; gz++) {
      for (let gx = 0; gx < cols; gx++) {
        const norm = (heights[gz * cols + gx] - minH) / span;
        const r = Math.round(24 + norm * 165);
        const g = Math.round(45 + norm * 175);
        const b = Math.round(35 + norm * 130);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * cellW, gz * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }
  }, [open, heights]);

  if (!open) return null;

  const paintAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const nz = (e.clientY - rect.top) / Math.max(1, rect.height);
    setHeights((prev) =>
      sculptHeightfield(prev, segments, nx, nz, brushRadius, 0.35, brushMode)
    );
  };

  const handleSpawnTerrain = () => {
    const node = buildTerrainSceneNode({
      name: 'Sculpted Terrain',
      width: terrainSize,
      depth: terrainSize,
      segments,
      heights,
      color: terrainColor,
    });
    appendSceneNodes([node], 'Spawn Sculpted Terrain');
    setTerrainModalOpen(false);
  };

  const handleSpawnSplineTrack = () => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx = 18 + Math.sin(a * 2) * 4;
      const rz = 14 + Math.cos(a * 3) * 3;
      pts.push([Math.cos(a) * rx, 0.25, Math.sin(a) * rz]);
    }
    const node = buildSplineRoadNode(pts, 5.5, true);
    appendSceneNodes([node], 'Spawn 3D Spline RaceTrack');
    setTerrainModalOpen(false);
  };

  const handleScatterFoliage = () => {
    const trees = scatterFoliageNodes(foliageCount, terrainSize * 0.42, Date.now() % 97);
    appendSceneNodes(trees, `Scatter ${trees.length} Batched Foliage Props`);
    setTerrainModalOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setTerrainModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(760px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Mountain size={16} style={{ color: 'var(--accent-green)' }} />
            <strong>Terrain Sculptor, Foliage Brush &amp; 3D Spline Level Design</strong>
          </div>
          <button className="icon-btn" onClick={() => setTerrainModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 14, padding: 16 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
              Paint directly on heightmap ({brushMode}):
            </div>
            <canvas
              ref={canvasRef}
              width={256}
              height={256}
              style={{
                width: '100%',
                borderRadius: 6,
                border: '1px solid var(--border-strong)',
                cursor: 'crosshair',
              }}
              onMouseDown={(e) => {
                setPainting(true);
                paintAt(e);
              }}
              onMouseMove={(e) => {
                if (painting) paintAt(e);
              }}
              onMouseUp={() => setPainting(false)}
              onMouseLeave={() => setPainting(false)}
            />
            <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
              {(['raise', 'lower', 'smooth', 'flatten'] as TerrainBrushMode[]).map((m) => (
                <button
                  key={m}
                  className={`icon-btn ${brushMode === m ? 'primary' : ''}`}
                  onClick={() => setBrushMode(m)}
                >
                  {m}
                </button>
              ))}
              <button
                className="icon-btn"
                onClick={() =>
                  setHeights(generateProceduralHeights(segments, 3.6, 0.16, Math.floor(Math.random() * 500)))
                }
              >
                Randomize Hills
              </button>
            </div>
          </div>

          <div>
            <div className="inspector-section">
              <div className="inspector-section-title">Terrain &amp; HeightfieldCollider</div>
              <div className="prop-row">
                <span>Size ({terrainSize}m × {terrainSize}m)</span>
                <input
                  type="range"
                  min={16}
                  max={120}
                  step={4}
                  value={terrainSize}
                  onChange={(e) => setTerrainSize(Number(e.target.value))}
                />
              </div>
              <div className="prop-row">
                <span>Brush Radius ({brushRadius.toFixed(1)})</span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                />
              </div>
              <div className="prop-row">
                <span>Terrain Surface Color</span>
                <input
                  type="color"
                  value={terrainColor}
                  onChange={(e) => setTerrainColor(e.target.value)}
                />
              </div>
              <button
                className="icon-btn primary"
                style={{ width: '100%', height: 30, marginTop: 6 }}
                onClick={handleSpawnTerrain}
              >
                <Plus size={13} />
                <span>Generate 3D Terrain Mesh + Collider</span>
              </button>
            </div>

            <div className="inspector-section" style={{ marginBottom: 0 }}>
              <div className="inspector-section-title">Level Design: 3D Splines &amp; Batched Foliage</div>
              <div className="prop-row">
                <span>Foliage Count ({foliageCount} static-batched trees)</span>
                <input
                  type="range"
                  min={4}
                  max={40}
                  value={foliageCount}
                  onChange={(e) => setFoliageCount(Number(e.target.value))}
                />
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button className="icon-btn" style={{ flex: 1, height: 30 }} onClick={handleScatterFoliage}>
                  <Trees size={13} />
                  <span>Scatter Foliage (InstanceBatcher)</span>
                </button>
                <button className="icon-btn" style={{ flex: 1, height: 30 }} onClick={handleSpawnSplineTrack}>
                  <Route size={13} />
                  <span>Spawn 3D Spline Track</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
