import React, { useEffect, useMemo, useState } from 'react';
import { Gamepad2, Plus, Save, Smartphone, Trash2, X } from 'lucide-react';
import {
  evaluateActionStates,
  type InputActionValueType,
  type InputDeviceKind,
} from '../core/inputSystem';
import { useEditorStore } from '../store/useEditorStore';

export const InputEditorModal: React.FC = () => {
  const open = useEditorStore((s) => s.inputModalOpen);
  const inputMap = useEditorStore((s) => s.inputMap);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setInputModalOpen = useEditorStore((s) => s.setInputModalOpen);
  const updateInputMap = useEditorStore((s) => s.updateInputMap);
  const saveInputMapToProject = useEditorStore((s) => s.saveInputMapToProject);

  const [selectedActionId, setSelectedActionId] = useState<string>(
    inputMap.actions[0]?.id ?? ''
  );
  const [newActionName, setNewActionName] = useState('');
  const [newActionType, setNewActionType] = useState<InputActionValueType>('button');
  const [listeningBind, setListeningBind] = useState(false);
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open) return;
    const onDown = (e: KeyboardEvent) => {
      if (listeningBind && selectedActionId) {
        e.preventDefault();
        const code = e.code;
        updateInputMap({
          ...inputMap,
          actions: inputMap.actions.map((a) =>
            a.id === selectedActionId
              ? {
                  ...a,
                  bindings: [
                    ...a.bindings,
                    { id: `b-${Date.now().toString(36)}`, device: 'keyboard', control: code },
                  ],
                }
              : a
          ),
        });
        setListeningBind(false);
        return;
      }
      setPressedKeys((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        return next;
      });
    };
    const onUp = (e: KeyboardEvent) => {
      setPressedKeys((prev) => {
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [open, listeningBind, selectedActionId, inputMap, updateInputMap]);

  const liveStates = useMemo(
    () => evaluateActionStates(inputMap, pressedKeys),
    [inputMap, pressedKeys]
  );

  if (!open) return null;

  const selectedAction =
    inputMap.actions.find((a) => a.id === selectedActionId) ?? inputMap.actions[0] ?? null;

  const handleAddAction = () => {
    const clean = newActionName.trim();
    if (!clean) return;
    const id = `act-${Date.now().toString(36)}`;
    updateInputMap({
      ...inputMap,
      actions: [...inputMap.actions, { id, name: clean, valueType: newActionType, bindings: [] }],
    });
    setSelectedActionId(id);
    setNewActionName('');
  };

  const handleAddDeviceBinding = (device: InputDeviceKind, control: string) => {
    if (!selectedAction) return;
    updateInputMap({
      ...inputMap,
      actions: inputMap.actions.map((a) =>
        a.id === selectedAction.id
          ? {
              ...a,
              bindings: [
                ...a.bindings,
                { id: `b-${Date.now().toString(36)}`, device, control },
              ],
            }
          : a
      ),
    });
  };

  return (
    <div className="modal-backdrop" onClick={() => setInputModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(780px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Gamepad2 size={16} style={{ color: 'var(--accent)' }} />
            <strong>Input Action Editor &amp; TouchControls (.luinput.json)</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="icon-btn primary"
              disabled={!activeProject}
              onClick={() => void saveInputMapToProject()}
            >
              <Save size={12} />
              <span>Save .luinput.json</span>
            </button>
            <button className="icon-btn" onClick={() => setInputModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: 380, maxHeight: '74vh' }}>
          {/* Left: Actions List + Live Tester */}
          <div style={{ borderRight: '1px solid var(--border)', padding: 12, overflow: 'auto' }}>
            <div className="inspector-section-title">Actions ({inputMap.actions.length})</div>
            {inputMap.actions.map((act) => {
              const st = liveStates[act.name];
              return (
                <div
                  key={act.id}
                  className={`tree-row ${selectedAction?.id === act.id ? 'selected' : ''}`}
                  onClick={() => setSelectedActionId(act.id)}
                >
                  <div className="tree-row-main">
                    <span
                      className="status-dot"
                      style={{
                        background: st?.active ? 'var(--accent-green)' : 'var(--border-strong)',
                      }}
                    />
                    <strong>{act.name}</strong>
                  </div>
                  <span className="tree-tag">
                    {st?.active && act.valueType === 'axis2d'
                      ? `(${st.x},${st.y})`
                      : act.valueType}
                  </span>
                </div>
              );
            })}

            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <input
                className="field-input"
                placeholder="New action name..."
                value={newActionName}
                onChange={(e) => setNewActionName(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 4 }}>
                <select
                  className="select-compact"
                  style={{ flex: 1 }}
                  value={newActionType}
                  onChange={(e) => setNewActionType(e.target.value as InputActionValueType)}
                >
                  <option value="button">Button</option>
                  <option value="axis1d">Axis 1D</option>
                  <option value="axis2d">Axis 2D</option>
                </select>
                <button className="icon-btn primary" onClick={handleAddAction}>
                  <Plus size={12} />
                </button>
              </div>
            </div>

            <div style={{ marginTop: 12, fontSize: 10, color: 'var(--text-muted)' }}>
              Live Tester: hold WASD / Space / Shift now to test active indicators above.
            </div>
          </div>

          {/* Right: Bindings + TouchControls Config */}
          <div style={{ padding: 14, overflow: 'auto' }}>
            {selectedAction && (
              <div className="inspector-section">
                <div className="inspector-section-title">
                  <span>Bindings for &ldquo;{selectedAction.name}&rdquo;</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className={`icon-btn ${listeningBind ? 'primary' : ''}`}
                      onClick={() => setListeningBind((v) => !v)}
                    >
                      {listeningBind ? 'Press any Key...' : '+ Listen Key'}
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => handleAddDeviceBinding('gamepad', 'GamepadButton0')}
                    >
                      + Gamepad
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() =>
                        handleAddDeviceBinding('touch', `TouchButton${selectedAction.name}`)
                      }
                    >
                      + Touch
                    </button>
                  </div>
                </div>

                {selectedAction.bindings.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '5px 8px',
                      marginBottom: 4,
                      borderRadius: 4,
                      background: 'var(--bg-root)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="chip">{b.device}</span>
                      <code>{b.control}</code>
                      {b.compositePart && <span className="tree-tag">[{b.compositePart}]</span>}
                    </div>
                    <button
                      className="tree-mini-btn"
                      onClick={() =>
                        updateInputMap({
                          ...inputMap,
                          actions: inputMap.actions.map((a) =>
                            a.id === selectedAction.id
                              ? { ...a, bindings: a.bindings.filter((x) => x.id !== b.id) }
                              : a
                          ),
                        })
                      }
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="inspector-section" style={{ marginBottom: 0 }}>
              <div className="inspector-section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Smartphone size={12} />
                  Mobile TouchControls Overlay
                </span>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={inputMap.touchControlsEnabled}
                    onChange={(e) =>
                      updateInputMap({ ...inputMap, touchControlsEnabled: e.target.checked })
                    }
                  />
                  <span>Enabled</span>
                </label>
              </div>
              {inputMap.touchWidgets.map((tw) => (
                <div className="prop-row" key={tw.id}>
                  <span>
                    <strong>{tw.label}</strong> ({tw.kind}) → <code>{tw.actionName}</code>
                  </span>
                  <span className="tree-tag">
                    {tw.anchor} · {tw.size}px
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
