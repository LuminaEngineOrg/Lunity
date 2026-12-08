import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl + Alt', 'Exit Play Mode and release game cursor capture'],
  ['Ctrl + P', 'Start Play Mode (edit mode only)'],
  ['RMB + WASD / Q / E / Shift', 'Scene Fly Camera (Scroll adjusts speed)'],
  ['Alt + LMB / MMB / Scroll', 'Orbit / Pan / Zoom Scene Camera'],
  ['Q / W / E / R', 'Hand / Move / Rotate / Scale Gizmo'],
  ['X / V / F / 5', 'Local-Global / Vertex Snap / Focus Selected / Persp-Iso'],
  ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / Redo'],
  ['Ctrl + D / F2 / Del', 'Duplicate Subtree / Rename / Delete'],
  ['Ctrl + S / Ctrl + Space', 'Save Scene or Script / Script API Autocomplete'],
  ['Shift + Space', 'Maximize / Restore Focused Dock Panel (edit mode only)'],
];

export const HelpDocsModal: React.FC = () => {
  const open = useEditorStore((s) => s.helpModalOpen);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setHelpModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(680px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={16} style={{ color: 'var(--accent)' }} />
            <strong>Lunity v0.22 — Keyboard &amp; Viewport Reference</strong>
          </div>
          <button className="icon-btn" onClick={() => setHelpModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16 }}>
          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">Editor &amp; Play Mode Shortcuts</div>
            {SHORTCUTS.map(([keys, desc]) => (
              <div className="prop-row" key={keys}>
                <code style={{ color: 'var(--accent-active-text)' }}>{keys}</code>
                <span>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
