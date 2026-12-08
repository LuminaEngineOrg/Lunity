import React, { useState } from 'react';
import { BookOpen, Car, Crosshair, Keyboard, Mountain, Play, X } from 'lucide-react';
import {
  buildSplineRoadNode,
  buildTerrainSceneNode,
  generateProceduralHeights,
  scatterFoliageNodes,
} from '../core/terrainTools';
import { buildVfxSceneNode, VFX_PRESETS } from '../core/vfxStudio';
import { buildTemplateScene } from '../core/projectFs';
import { useEditorStore } from '../store/useEditorStore';

const SHORTCUTS: Array<[string, string]> = [
  ['RMB + WASD / Q / E / Shift', 'Unity Fly Camera (Scroll adjusts speed)'],
  ['Alt + LMB / MMB / Scroll', 'Orbit / Pan / Zoom Scene Camera'],
  ['Q / W / E / R', 'Hand / Move / Rotate / Scale Gizmo'],
  ['X / V / F / 5', 'Local↔Global / Vertex Snap / Focus Selected / Persp↔Iso'],
  ['Ctrl + P', 'Toggle Play / Stop Mode (with auto-rollback)'],
  ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / Redo'],
  ['Ctrl + D / F2 / Del', 'Duplicate Subtree / Rename / Delete'],
  ['Ctrl + S / Ctrl + Space', 'Save Scene or Script / Script API Autocomplete'],
  ['Shift + Space', 'Maximize / Restore Focused Dock Panel'],
];

export const HelpDocsModal: React.FC = () => {
  const open = useEditorStore((s) => s.helpModalOpen);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);
  const loadDemoScene = useEditorStore((s) => s.loadDemoScene);
  const createProject = useEditorStore((s) => s.createProject);

  const [tab, setTab] = useState<'demos' | 'shortcuts'>('demos');

  if (!open) return null;

  const launchDemo = (kind: 'racing' | 'fps' | 'platformer') => {
    if (kind === 'racing') {
      const base = buildTemplateScene('physics-sandbox', 'LuminaGP_Demo');
      const trackPts: Array<[number, number, number]> = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        trackPts.push([Math.cos(a) * 20, 0.15, Math.sin(a) * 14]);
      }
      const track = buildSplineRoadNode(trackPts, 5.5, true);
      const trees = scatterFoliageNodes(10, 28, 13);
      const trail = buildVfxSceneNode(VFX_PRESETS.trail);
      loadDemoScene({ ...base, nodes: [...base.nodes, track, trail, ...trees] });
    } else if (kind === 'fps') {
      void createProject(
        `virtual://zombie-fps-demo-${Date.now().toString(36)}`,
        'ZombieShooterFPS',
        'zombie-fps'
      );
    } else {
      const base = buildTemplateScene('empty-3d', 'Platformer_Island_Demo');
      const terrain = buildTerrainSceneNode({
        name: 'Island Terrain',
        width: 44,
        depth: 44,
        segments: 20,
        heights: generateProceduralHeights(20, 3.0, 0.15, 77),
        color: '#3f6212',
      });
      const magic = buildVfxSceneNode(VFX_PRESETS.magic);
      magic.transform.position = [0, 2.2, 0];
      loadDemoScene({ ...base, nodes: [...base.nodes, terrain, magic] });
    }
    setHelpModalOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setHelpModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(740px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={16} style={{ color: 'var(--accent)' }} />
            <strong>Lunity v0.21 — Demo Projects, Onboarding &amp; Shortcuts</strong>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              className={`icon-btn ${tab === 'demos' ? 'primary' : ''}`}
              onClick={() => setTab('demos')}
            >
              <Play size={12} />
              <span>Demo Games</span>
            </button>
            <button
              className={`icon-btn ${tab === 'shortcuts' ? 'primary' : ''}`}
              onClick={() => setTab('shortcuts')}
            >
              <Keyboard size={12} />
              <span>Shortcuts</span>
            </button>
            <button className="icon-btn" onClick={() => setHelpModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16 }}>
          {tab === 'demos' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
              <div className="recent-card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Car size={20} style={{ color: '#ef4444' }} />
                  <div>
                    <strong>Lumina GP — 3D Racing Sandbox</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Vehicle RigidBody + Test Ramp + 3D Spline RaceTrack + Turbo Trail VFX + Static-Batched Pine Trees.
                    </div>
                  </div>
                </div>
                <button className="icon-btn primary" onClick={() => launchDemo('racing')}>
                  Load Demo
                </button>
              </div>

              <div className="recent-card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Crosshair size={20} style={{ color: '#38bdf8' }} />
                  <div>
                    <strong>Zombie FPS — Pistol vs Zombies (Playable)</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      First-Person Camera + 3D Pistol Rig + 5 Zombies (Walker/Runner/Brute) + ZombieFpsPlayer.ts &amp; ZombieAI.ts + Live HUD.
                    </div>
                  </div>
                </div>
                <button className="icon-btn primary" onClick={() => launchDemo('fps')}>
                  Load Demo
                </button>
              </div>

              <div className="recent-card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Mountain size={20} style={{ color: '#3ddc97' }} />
                  <div>
                    <strong>3D Platformer Island</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Sculpted Procedural Heightfield Terrain + Arcane Aura VFX + Hero Cube ready for scripting.
                    </div>
                  </div>
                </div>
                <button className="icon-btn primary" onClick={() => launchDemo('platformer')}>
                  Load Demo
                </button>
              </div>
            </div>
          ) : (
            <div className="inspector-section" style={{ marginBottom: 0 }}>
              <div className="inspector-section-title">Keyboard &amp; Viewport Reference</div>
              {SHORTCUTS.map(([keys, desc]) => (
                <div className="prop-row" key={keys}>
                  <code style={{ color: 'var(--accent-active-text)' }}>{keys}</code>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
