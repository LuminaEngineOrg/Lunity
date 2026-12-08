import React, { useEffect, useRef, useState } from 'react';
import { Film, GitBranch, Pause, Play, Plus, Save, Sparkles, X } from 'lucide-react';
import {
  collectTriggeredEvents,
  evaluateNextAnimatorState,
  sampleClipTransform,
} from '../core/animationSystem';
import { useEditorStore } from '../store/useEditorStore';

export const AnimationModal: React.FC = () => {
  const open = useEditorStore((s) => s.animationModalOpen);
  const clip = useEditorStore((s) => s.animationClip);
  const machine = useEditorStore((s) => s.animatorMachine);
  const scene = useEditorStore((s) => s.scene);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setAnimationModalOpen = useEditorStore((s) => s.setAnimationModalOpen);
  const updateAnimationClip = useEditorStore((s) => s.updateAnimationClip);
  const updateAnimatorMachine = useEditorStore((s) => s.updateAnimatorMachine);
  const setNodeTransformLive = useEditorStore((s) => s.setNodeTransformLive);
  const saveAnimationToProject = useEditorStore((s) => s.saveAnimationToProject);
  const log = useEditorStore((s) => s.log);

  const [tab, setTab] = useState<'timeline' | 'animator'>('timeline');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [activeState, setActiveState] = useState(machine.defaultState);
  const [newEventName, setNewEventName] = useState('OnFootstep');
  const prevTimeRef = useRef(0);

  const selectedNode = scene.nodes.find((n) => n.id === selectedNodeIds[0]) ?? null;

  useEffect(() => {
    if (!open || !playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTime((prev) => {
        let next = prev + dt;
        if (next > clip.duration) {
          next = clip.loop ? next % clip.duration : clip.duration;
          if (!clip.loop) setPlaying(false);
        }
        const fired = collectTriggeredEvents(clip, prevTimeRef.current, next);
        for (const ev of fired) {
          log('info', `[AnimEvent] ${ev.eventName} @ ${ev.time.toFixed(2)}s`, 'Lunity.Animation');
        }
        prevTimeRef.current = next;
        return next;
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, playing, clip, log]);

  // Live-preview sampled animation on selected 3D object
  useEffect(() => {
    if (!open || !selectedNode || (!playing && time === 0)) return;
    const sampled = sampleClipTransform(clip, time, selectedNode.transform);
    setNodeTransformLive(selectedNode.id, sampled);
  }, [open, time, playing, clip, selectedNode?.id]);

  // Evaluate Animator State Machine transitions whenever parameters change
  useEffect(() => {
    const tr = evaluateNextAnimatorState(machine, activeState);
    if (tr) {
      setActiveState(tr.nextState);
      log(
        'info',
        `Animator crossFadeTo("${tr.nextState}", ${tr.crossFadeSec}s)`,
        'Lunity.Animator'
      );
    }
  }, [machine, activeState, log]);

  if (!open) return null;

  const recordKeyframe = () => {
    if (!selectedNode) return;
    const tRounded = Math.round(time * 100) / 100;
    const nextTracks = [...clip.tracks];
    const pairs: Array<[typeof clip.tracks[number]['property'], number]> = [
      ['position.x', selectedNode.transform.position[0]],
      ['position.y', selectedNode.transform.position[1]],
      ['position.z', selectedNode.transform.position[2]],
      ['rotation.y', selectedNode.transform.rotation[1]],
    ];
    for (const [prop, val] of pairs) {
      let tr = nextTracks.find((x) => x.property === prop);
      if (!tr) {
        tr = { id: `tr-${prop}`, property: prop, keyframes: [] };
        nextTracks.push(tr);
      }
      tr.keyframes = [
        ...tr.keyframes.filter((k) => Math.abs(k.time - tRounded) > 0.02),
        { id: `kf-${Date.now()}-${prop}`, time: tRounded, value: val, easing: 'easeInOut' as const },
      ].sort((a, b) => a.time - b.time);
    }
    updateAnimationClip({ ...clip, tracks: nextTracks });
    log('info', `Recorded keyframes for "${selectedNode.name}" @ ${tRounded}s`, 'Lunity.Animation');
  };

  return (
    <div className="modal-backdrop" onClick={() => setAnimationModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(820px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Film size={16} style={{ color: '#c084fc' }} />
            <strong>Animation Editor, State Machine &amp; Cutscene Timeline</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`icon-btn ${tab === 'timeline' ? 'primary' : ''}`}
              onClick={() => setTab('timeline')}
            >
              <Film size={12} />
              <span>Dope Sheet</span>
            </button>
            <button
              className={`icon-btn ${tab === 'animator' ? 'primary' : ''}`}
              onClick={() => setTab('animator')}
            >
              <GitBranch size={12} />
              <span>State Machine</span>
            </button>
            <button
              className="icon-btn primary"
              disabled={!activeProject}
              onClick={() => void saveAnimationToProject()}
            >
              <Save size={12} />
              <span>Save .luanim</span>
            </button>
            <button className="icon-btn" onClick={() => setAnimationModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16, maxHeight: '74vh', overflow: 'auto' }}>
          {tab === 'timeline' ? (
            <>
              <div className="inspector-section">
                <div className="inspector-section-title">
                  <span>
                    Clip: <strong>{clip.name}</strong> · Target:{' '}
                    {selectedNode ? selectedNode.name : 'Select a GameObject'}
                  </span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      className="icon-btn primary"
                      onClick={() => setPlaying((p) => !p)}
                    >
                      {playing ? <Pause size={12} /> : <Play size={12} />}
                      <span>{playing ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      className="icon-btn"
                      disabled={!selectedNode}
                      onClick={recordKeyframe}
                    >
                      <Plus size={12} />
                      <span>Record Key @ {time.toFixed(2)}s</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', width: 52 }}>{time.toFixed(2)}s</span>
                  <input
                    type="range"
                    min={0}
                    max={clip.duration}
                    step={0.02}
                    value={time}
                    style={{ flex: 1 }}
                    onChange={(e) => {
                      setPlaying(false);
                      setTime(Number(e.target.value));
                    }}
                  />
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    {clip.duration.toFixed(1)}s
                  </span>
                </div>

                {clip.tracks.map((tr) => (
                  <div
                    key={tr.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '120px 1fr',
                      alignItems: 'center',
                      gap: 8,
                      padding: '5px 8px',
                      marginBottom: 4,
                      borderRadius: 4,
                      background: 'var(--bg-root)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <code style={{ fontSize: 11 }}>{tr.property}</code>
                    <div style={{ position: 'relative', height: 18, background: 'var(--bg-input)', borderRadius: 3 }}>
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: `${(time / Math.max(0.01, clip.duration)) * 100}%`,
                          width: 2,
                          background: 'var(--accent)',
                        }}
                      />
                      {tr.keyframes.map((kf) => (
                        <div
                          key={kf.id}
                          title={`${kf.time}s → ${kf.value} (${kf.easing})`}
                          style={{
                            position: 'absolute',
                            top: 4,
                            left: `calc(${(kf.time / Math.max(0.01, clip.duration)) * 100}% - 5px)`,
                            width: 10,
                            height: 10,
                            transform: 'rotate(45deg)',
                            background: '#c084fc',
                            border: '1px solid #ffffff',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">
                  <span>Keyframe Events (EventBus Signals)</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      className="field-input"
                      style={{ width: 140 }}
                      value={newEventName}
                      onChange={(e) => setNewEventName(e.target.value)}
                    />
                    <button
                      className="icon-btn"
                      onClick={() => {
                        if (!newEventName.trim()) return;
                        updateAnimationClip({
                          ...clip,
                          events: [
                            ...clip.events,
                            {
                              id: `ev-${Date.now().toString(36)}`,
                              time: Math.round(time * 100) / 100,
                              eventName: newEventName.trim(),
                            },
                          ],
                        });
                      }}
                    >
                      <Sparkles size={11} />
                      <span>Add @ {time.toFixed(2)}s</span>
                    </button>
                  </div>
                </div>
                {clip.events.map((ev) => (
                  <div className="prop-row" key={ev.id}>
                    <span>
                      <strong>{ev.eventName}</strong>
                    </span>
                    <span className="chip">{ev.time.toFixed(2)}s</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 12 }}>
              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">Parameters (Live Test)</div>
                {machine.parameters.map((param) => (
                  <div className="prop-row" key={param.name}>
                    <span>{param.name}</span>
                    {param.type === 'float' ? (
                      <input
                        type="number"
                        step={0.1}
                        className="field-input"
                        style={{ width: 72 }}
                        value={Number(param.value)}
                        onChange={(e) =>
                          updateAnimatorMachine({
                            ...machine,
                            parameters: machine.parameters.map((p) =>
                              p.name === param.name ? { ...p, value: Number(e.target.value) || 0 } : p
                            ),
                          })
                        }
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={Boolean(param.value)}
                        onChange={(e) =>
                          updateAnimatorMachine({
                            ...machine,
                            parameters: machine.parameters.map((p) =>
                              p.name === param.name ? { ...p, value: e.target.checked } : p
                            ),
                          })
                        }
                      />
                    )}
                  </div>
                ))}
                <div style={{ marginTop: 12 }}>
                  <span className="chip accent">Active State: {activeState}</span>
                </div>
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">Animator State Graph (AnimationComponent)</div>
                <svg
                  width="100%"
                  height="260"
                  viewBox="0 0 420 260"
                  style={{ background: 'var(--bg-root)', borderRadius: 6, border: '1px solid var(--border)' }}
                >
                  {machine.transitions.map((tr) => {
                    const from = machine.states.find((s) => s.name === tr.from);
                    const to = machine.states.find((s) => s.name === tr.to);
                    if (!from || !to) return null;
                    return (
                      <g key={tr.id}>
                        <line
                          x1={from.x + 55}
                          y1={from.y + 20}
                          x2={to.x + 55}
                          y2={to.y + 20}
                          stroke="#8cb8ff"
                          strokeWidth="1.6"
                          strokeDasharray="4 2"
                        />
                        <text
                          x={(from.x + to.x) / 2 + 55}
                          y={(from.y + to.y) / 2 + 15}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#94a3b8"
                        >
                          {tr.parameter} {tr.operator} {String(tr.threshold)} ({tr.crossFadeSec}s)
                        </text>
                      </g>
                    );
                  })}

                  {machine.states.map((st) => {
                    const isActive = st.name === activeState;
                    return (
                      <g
                        key={st.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setActiveState(st.name)}
                      >
                        <rect
                          x={st.x}
                          y={st.y}
                          width={110}
                          height={40}
                          rx={6}
                          fill={isActive ? 'rgba(79,140,255,0.28)' : '#20242e'}
                          stroke={isActive ? '#4f8cff' : '#3c4558'}
                          strokeWidth={isActive ? 2 : 1}
                        />
                        <text
                          x={st.x + 55}
                          y={st.y + 18}
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="#e6ebf5"
                        >
                          {st.name}
                        </text>
                        <text
                          x={st.x + 55}
                          y={st.y + 32}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#8b95aa"
                        >
                          speed {st.speed}×
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
