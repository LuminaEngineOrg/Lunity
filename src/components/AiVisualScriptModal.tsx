import React, { useMemo, useState } from 'react';
import { Bot, Code2, Compass, Plus, Sparkles, X } from 'lucide-react';
import {
  bakeNavMeshFromScene,
  compileVisualGraphToTs,
  createDefaultVisualGraph,
  findNavMeshPath,
  type NavMeshGrid,
  type VisualGraphDoc,
} from '../core/navMeshAndVisualScript';
import { useEditorStore } from '../store/useEditorStore';

export const AiVisualScriptModal: React.FC = () => {
  const open = useEditorStore((s) => s.aiModalOpen);
  const scene = useEditorStore((s) => s.scene);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setAiModalOpen = useEditorStore((s) => s.setAiModalOpen);
  const createNewScript = useEditorStore((s) => s.createNewScript);
  const log = useEditorStore((s) => s.log);

  const [tab, setTab] = useState<'navmesh' | 'visual'>('navmesh');
  const [agentRadius, setAgentRadius] = useState(0.5);
  const [cellSize, setCellSize] = useState(1.0);
  const [navMesh, setNavMesh] = useState<NavMeshGrid>(() =>
    bakeNavMeshFromScene(scene.nodes, 24, 1.0, 0.5)
  );
  const [graph, setGraph] = useState<VisualGraphDoc>(() => createDefaultVisualGraph());

  const demoPath = useMemo(
    () => findNavMeshPath(navMesh, [-9, -9], [9, 9]),
    [navMesh]
  );

  const generatedTs = useMemo(() => compileVisualGraphToTs(graph), [graph]);

  if (!open) return null;

  const handleBake = () => {
    const baked = bakeNavMeshFromScene(scene.nodes, 24, cellSize, agentRadius);
    setNavMesh(baked);
    log(
      'info',
      `Baked NavMesh (${baked.cols}×${baked.cols}): ${baked.walkableCount} walkable, ${baked.blockedCount} blocked cells`,
      'Lunity.NavMesh'
    );
  };

  const handleExportGraphToScript = async () => {
    await createNewScript(graph.name, generatedTs);
    setAiModalOpen(false);
  };

  const addActionNode = () => {
    const id = `vn-${Date.now().toString(36)}`;
    const lastUpdate = graph.nodes.find((n) => n.kind === 'event-update');
    setGraph({
      ...graph,
      nodes: [
        ...graph.nodes,
        {
          id,
          kind: 'action-log',
          title: 'Log Signal',
          x: 220 + (graph.nodes.length % 2) * 140,
          y: 230,
          params: { message: 'AI Agent Tick' },
        },
      ],
      edges: lastUpdate
        ? [...graph.edges, { id: `ve-${id}`, fromNodeId: lastUpdate.id, toNodeId: id }]
        : graph.edges,
    });
  };

  return (
    <div className="modal-backdrop" onClick={() => setAiModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(860px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bot size={16} style={{ color: '#38bdf8' }} />
            <strong>AI Navigation (NavMesh Baker) &amp; Visual Scripting (Event Graph)</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`icon-btn ${tab === 'navmesh' ? 'primary' : ''}`}
              onClick={() => setTab('navmesh')}
            >
              <Compass size={12} />
              <span>NavMesh &amp; A*</span>
            </button>
            <button
              className={`icon-btn ${tab === 'visual' ? 'primary' : ''}`}
              onClick={() => setTab('visual')}
            >
              <Sparkles size={12} />
              <span>Event Graph</span>
            </button>
            <button className="icon-btn" onClick={() => setAiModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16, maxHeight: '76vh', overflow: 'auto' }}>
          {tab === 'navmesh' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 14 }}>
              <div>
                <div className="inspector-section">
                  <div className="inspector-section-title">NavMesh Agent Settings</div>
                  <div className="prop-row">
                    <span>Agent Radius ({agentRadius.toFixed(2)}m)</span>
                    <input
                      type="range"
                      min={0.2}
                      max={1.5}
                      step={0.1}
                      value={agentRadius}
                      onChange={(e) => setAgentRadius(Number(e.target.value))}
                    />
                  </div>
                  <div className="prop-row">
                    <span>Grid Cell Size ({cellSize.toFixed(2)}m)</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.25}
                      value={cellSize}
                      onChange={(e) => setCellSize(Number(e.target.value))}
                    />
                  </div>
                  <button
                    className="icon-btn primary"
                    style={{ width: '100%', height: 30, marginTop: 6 }}
                    onClick={handleBake}
                  >
                    Bake NavMesh from Scene
                  </button>
                </div>

                <div className="inspector-section" style={{ marginBottom: 0 }}>
                  <div className="inspector-section-title">Bake &amp; A* Stats</div>
                  <div className="prop-row">
                    <span>Walkable Cells</span>
                    <strong>{navMesh.walkableCount}</strong>
                  </div>
                  <div className="prop-row">
                    <span>Blocked Obstacles</span>
                    <strong>{navMesh.blockedCount}</strong>
                  </div>
                  <div className="prop-row">
                    <span>A* Test Path Waypoints</span>
                    <span className="chip accent">{demoPath.length} pts</span>
                  </div>
                </div>
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">
                  NavMesh Top-Down Preview (Cyan = Walkable · Red = Obstacle · Yellow = A* Path)
                </div>
                <svg
                  width="100%"
                  height="300"
                  viewBox={`0 0 ${navMesh.cols * 12} ${navMesh.cols * 12}`}
                  style={{ background: '#0b101b', borderRadius: 6, border: '1px solid var(--border)' }}
                >
                  {navMesh.walkable.map((isWalk, idx) => {
                    const gx = idx % navMesh.cols;
                    const gz = Math.floor(idx / navMesh.cols);
                    return (
                      <rect
                        key={idx}
                        x={gx * 12 + 0.5}
                        y={gz * 12 + 0.5}
                        width={11}
                        height={11}
                        fill={isWalk ? 'rgba(56,189,248,0.22)' : 'rgba(239,68,68,0.65)'}
                        rx={1.5}
                      />
                    );
                  })}
                  {demoPath.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={demoPath
                        .map(([wx, wz]) => {
                          const px = ((wx + navMesh.boundsSize / 2) / navMesh.cellSize) * 12;
                          const py = ((wz + navMesh.boundsSize / 2) / navMesh.cellSize) * 12;
                          return `${px},${py}`;
                        })
                        .join(' ')}
                    />
                  )}
                </svg>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 12 }}>
              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">
                  <span>Visual Event Graph ({graph.name})</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="icon-btn" onClick={addActionNode}>
                      <Plus size={11} />
                      <span>Add Node</span>
                    </button>
                    <button
                      className="icon-btn primary"
                      disabled={!activeProject}
                      onClick={() => void handleExportGraphToScript()}
                    >
                      <Code2 size={11} />
                      <span>Compile to TS &amp; Hot-Reload</span>
                    </button>
                  </div>
                </div>
                <svg
                  width="100%"
                  height="280"
                  viewBox="0 0 460 280"
                  style={{ background: 'var(--bg-root)', borderRadius: 6, border: '1px solid var(--border)' }}
                >
                  {graph.edges.map((e) => {
                    const a = graph.nodes.find((n) => n.id === e.fromNodeId);
                    const b = graph.nodes.find((n) => n.id === e.toNodeId);
                    if (!a || !b) return null;
                    return (
                      <line
                        key={e.id}
                        x1={a.x + 130}
                        y1={a.y + 22}
                        x2={b.x}
                        y2={b.y + 22}
                        stroke="#38bdf8"
                        strokeWidth="2"
                      />
                    );
                  })}
                  {graph.nodes.map((n) => {
                    const isEvent = n.kind.startsWith('event-');
                    return (
                      <g key={n.id}>
                        <rect
                          x={n.x}
                          y={n.y}
                          width={130}
                          height={44}
                          rx={6}
                          fill={isEvent ? 'rgba(79,140,255,0.22)' : 'rgba(61,220,151,0.16)'}
                          stroke={isEvent ? '#4f8cff' : '#3ddc97'}
                        />
                        <text x={n.x + 65} y={n.y + 20} textAnchor="middle" fontSize="11" fontWeight="700" fill="#e6ebf5">
                          {n.title}
                        </text>
                        <text x={n.x + 65} y={n.y + 34} textAnchor="middle" fontSize="9" fill="#94a3b8">
                          {Object.values(n.params)[0] ?? n.kind}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">Generated TypeScript Preview</div>
                <pre
                  style={{
                    margin: 0,
                    padding: 8,
                    borderRadius: 5,
                    background: 'var(--bg-code)',
                    color: 'var(--text-code)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    maxHeight: 280,
                    overflow: 'auto',
                  }}
                >
                  {generatedTs}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
