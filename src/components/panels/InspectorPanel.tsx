import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clipboard,
  ClipboardPaste,
  GitBranch,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  createDefaultComponentProps,
  DEFAULT_LAYERS,
  getComponentSchema,
  searchComponentSchemas,
} from '../../core/componentRegistry';
import { checkGlslShaderCode } from '../../core/graphicsSettings';
import { computeAutoFitColliderProps } from '../../core/physicsSettings';
import { computePrefabOverrides } from '../../core/prefabSystem';
import { roundEditorValue } from '../../core/viewportMath';
import { useEditorStore } from '../../store/useEditorStore';
import { ContextMenu, type ContextMenuState } from '../ContextMenu';

interface ScrubberFieldProps {
  label: string;
  color: string;
  value: number;
  step?: number;
  onChange: (next: number) => void;
}

const ScrubberField: React.FC<ScrubberFieldProps> = ({
  label,
  color,
  value,
  step = 0.05,
  onChange,
}) => {
  const startScrub = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startVal = value;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const mult = ev.shiftKey ? 5 : ev.altKey ? 0.2 : 1;
      const next = roundEditorValue(startVal + dx * step * mult, 3);
      onChange(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="scrubber-wrap">
      <span
        className="scrubber-axis"
        style={{ color }}
        title="Drag left/right to scrub value"
        onMouseDown={startScrub}
      >
        {label}
      </span>
      <input
        type="number"
        step={step}
        className="field-input scrubber-input"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </div>
  );
};

export const InspectorPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const customTags = useEditorStore((s) => s.customTags);
  const componentClipboard = useEditorStore((s) => s.componentClipboard);
  const prefabCache = useEditorStore((s) => s.prefabCache);
  const prefabIsolation = useEditorStore((s) => s.prefabIsolation);
  const compiledScripts = useEditorStore((s) => s.compiledScripts);

  const renameNode = useEditorStore((s) => s.renameNode);
  const updateNodePatch = useEditorStore((s) => s.updateNodePatch);
  const updateSelectedNodesPatch = useEditorStore((s) => s.updateSelectedNodesPatch);
  const updateNodeTransform = useEditorStore((s) => s.updateNodeTransform);
  const addComponentToSelected = useEditorStore((s) => s.addComponentToSelected);
  const toggleComponentEnabled = useEditorStore((s) => s.toggleComponentEnabled);
  const updateComponentProp = useEditorStore((s) => s.updateComponentProp);
  const removeComponent = useEditorStore((s) => s.removeComponent);
  const moveComponentOrder = useEditorStore((s) => s.moveComponentOrder);
  const copyComponent = useEditorStore((s) => s.copyComponent);
  const pasteComponentToSelected = useEditorStore((s) => s.pasteComponentToSelected);
  const addCustomTag = useEditorStore((s) => s.addCustomTag);
  const ensurePrefabLoaded = useEditorStore((s) => s.ensurePrefabLoaded);
  const openPrefabIsolation = useEditorStore((s) => s.openPrefabIsolation);
  const applyPrefabOverrides = useEditorStore((s) => s.applyPrefabOverrides);
  const revertPrefabOverrides = useEditorStore((s) => s.revertPrefabOverrides);
  const createPrefabFromNode = useEditorStore((s) => s.createPrefabFromNode);
  const unpackPrefabInstance = useEditorStore((s) => s.unpackPrefabInstance);

  const [addCompOpen, setAddCompOpen] = useState(false);
  const [compSearch, setCompSearch] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [newTagDraft, setNewTagDraft] = useState('');
  const [addingTag, setAddingTag] = useState(false);

  const selectedNodes = useMemo(
    () => scene.nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [scene.nodes, selectedNodeIds]
  );

  const primary = selectedNodes[0] ?? null;
  const isMulti = selectedNodes.length > 1;
  const filteredSchemas = useMemo(() => {
    const builtins = searchComponentSchemas(compSearch);
    const q = compSearch.trim().toLowerCase();
    const userSchemas = Object.values(compiledScripts)
      .filter((s) => !s.error)
      .map((s) => s.schema)
      .filter(
        (s) =>
          !q ||
          s.type.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
      );
    return [...userSchemas, ...builtins];
  }, [compSearch, compiledScripts]);

  const prefabPath = primary?.prefabInstance?.prefabPath;
  useEffect(() => {
    if (prefabPath && !prefabCache[prefabPath]) {
      void ensurePrefabLoaded(prefabPath);
    }
  }, [prefabPath, prefabCache, ensurePrefabLoaded]);

  const prefabOverrides = useMemo(() => {
    if (!primary?.prefabInstance) return [];
    const pf = prefabCache[primary.prefabInstance.prefabPath];
    const src = pf?.nodes.find((n) => n.id === primary.prefabInstance?.sourceNodeId);
    if (!src) return [];
    return computePrefabOverrides(primary, src, primary.parentId === null);
  }, [primary, prefabCache]);

  if (!primary) {
    return (
      <div className="panel-content" style={{ color: 'var(--text-muted)', padding: 14 }}>
        Select a GameObject in Hierarchy or Scene View to inspect Transform, Materials, Lighting,
        and LuminaEngine Components.
      </div>
    );
  }

  const editVec3 = (
    axis: 'position' | 'rotation' | 'scale',
    index: 0 | 1 | 2,
    val: number
  ) => {
    const next: [number, number, number] = [...primary.transform[axis]];
    next[index] = val;
    updateNodeTransform(primary.id, axis, next);
  };

  return (
    <div className="panel-content">
      {/* Header: Active + Name + Tag + Layer + Static Flags */}
      <div className="inspector-section">
        {isMulti && (
          <div
            style={{
              marginBottom: 8,
              padding: '4px 8px',
              borderRadius: 4,
              background: 'var(--accent-soft)',
              color: 'var(--accent-active-text)',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            Multi-editing {selectedNodes.length} GameObjects (batch Tag / Layer / Active / Static)
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={primary.active}
            title="Active in Scene"
            onChange={(e) => {
              if (isMulti) updateSelectedNodesPatch({ active: e.target.checked }, 'Toggle Active');
              else updateNodePatch(primary.id, { active: e.target.checked }, 'Toggle Active');
            }}
          />
          <input
            className="field-input"
            style={{ height: 26, fontFamily: 'var(--font-ui)', fontSize: 12, fontWeight: 600 }}
            value={primary.name}
            disabled={isMulti}
            onChange={(e) => renameNode(primary.id, e.target.value)}
          />
        </div>

        <div className="inspector-grid-2">
          <div>
            <label className="form-label" style={{ marginBottom: 3 }}>Tag</label>
            <div style={{ display: 'flex', gap: 4 }}>
              <select
                className="select-compact"
                style={{ flex: 1 }}
                value={primary.tag}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setAddingTag(true);
                    return;
                  }
                  if (isMulti) updateSelectedNodesPatch({ tag: e.target.value }, 'Change Tag');
                  else updateNodePatch(primary.id, { tag: e.target.value }, 'Change Tag');
                }}
              >
                {customTags.map((tg) => (
                  <option key={tg} value={tg}>
                    {tg}
                  </option>
                ))}
                <option value="__add__">+ Add Tag...</option>
              </select>
            </div>
            {addingTag && (
              <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                <input
                  className="field-input"
                  placeholder="New tag"
                  value={newTagDraft}
                  onChange={(e) => setNewTagDraft(e.target.value)}
                />
                <button
                  className="icon-btn primary"
                  onClick={() => {
                    if (newTagDraft.trim()) {
                      addCustomTag(newTagDraft.trim());
                      updateNodePatch(primary.id, { tag: newTagDraft.trim() }, 'Set Custom Tag');
                    }
                    setNewTagDraft('');
                    setAddingTag(false);
                  }}
                >
                  OK
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="form-label" style={{ marginBottom: 3 }}>Layer</label>
            <select
              className="select-compact"
              style={{ width: '100%' }}
              value={primary.layer}
              onChange={(e) => {
                const layer = Number(e.target.value);
                if (isMulti) updateSelectedNodesPatch({ layer }, 'Change Layer');
                else updateNodePatch(primary.id, { layer }, 'Change Layer');
              }}
            >
              {DEFAULT_LAYERS.map((layerName, idx) => (
                <option key={layerName} value={idx}>
                  {idx}: {layerName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {(['batching', 'lod', 'navigation', 'occlusion'] as const).map((flag) => (
            <label
              key={flag}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 10,
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={primary.staticFlags[flag]}
                onChange={(e) => {
                  const nextFlags = { ...primary.staticFlags, [flag]: e.target.checked };
                  if (isMulti) updateSelectedNodesPatch({ staticFlags: nextFlags }, 'Update Static Flags');
                  else updateNodePatch(primary.id, { staticFlags: nextFlags }, 'Update Static Flags');
                }}
              />
              <span style={{ textTransform: 'capitalize' }}>{flag}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Stage 6 — Prefab Instance, Overrides & Variant Controls */}
      {primary.prefabInstance && !prefabIsolation && (
        <div className="inspector-section prefab-instance-card">
          <div className="inspector-section-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#7dd3fc' }}>
              <Package size={12} />
              Prefab Instance
            </span>
            {primary.prefabInstance.basePrefabPath && (
              <span className="asset-badge-lu">Variant</span>
            )}
          </div>
          <div className="tree-tag" style={{ marginBottom: 8 }}>
            {primary.prefabInstance.prefabPath}
          </div>

          {prefabOverrides.length > 0 && (
            <div className="prefab-overrides-box">
              <div style={{ fontWeight: 700, fontSize: 11, color: '#8cb8ff', marginBottom: 4 }}>
                Overrides ({prefabOverrides.length})
              </div>
              {prefabOverrides.map((diff) => (
                <div key={diff.field} style={{ fontSize: 10, color: 'var(--text-main)' }}>
                  • <strong>{diff.field}</strong>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <button
              className="icon-btn primary"
              onClick={() => void openPrefabIsolation(primary.prefabInstance!.prefabPath)}
            >
              Open Prefab
            </button>
            <button
              className="icon-btn"
              disabled={prefabOverrides.length === 0}
              onClick={() => void applyPrefabOverrides(primary.id)}
            >
              Apply All
            </button>
            <button
              className="icon-btn"
              disabled={prefabOverrides.length === 0}
              onClick={() => void revertPrefabOverrides(primary.id)}
            >
              Revert All
            </button>
            <button
              className="icon-btn"
              onClick={() => void createPrefabFromNode(primary.id, 'Prefabs', true)}
              title="Create Prefab Variant inheriting from this prefab"
            >
              <GitBranch size={11} />
              <span>Variant</span>
            </button>
            <button
              className="icon-btn"
              onClick={() => unpackPrefabInstance(primary.id)}
              title="Unpack into regular independent GameObjects"
            >
              <Unlink size={11} />
              <span>Unpack</span>
            </button>
          </div>
        </div>
      )}

      {/* Transform Section with Draggable Scrubbers */}
      <div className="inspector-section">
        <div
          className="inspector-section-title"
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              items: [
                {
                  label: 'Reset Transform',
                  onClick: () => {
                    updateNodeTransform(primary.id, 'position', [0, 0, 0]);
                    updateNodeTransform(primary.id, 'rotation', [0, 0, 0]);
                    updateNodeTransform(primary.id, 'scale', [1, 1, 1]);
                  },
                },
                { type: 'separator' },
                {
                  label: 'Reset Position',
                  onClick: () => updateNodeTransform(primary.id, 'position', [0, 0, 0]),
                },
                {
                  label: 'Reset Rotation',
                  onClick: () => updateNodeTransform(primary.id, 'rotation', [0, 0, 0]),
                },
                {
                  label: 'Reset Scale',
                  onClick: () => updateNodeTransform(primary.id, 'scale', [1, 1, 1]),
                },
              ],
            });
          }}
        >
          <span>Transform</span>
          <button
            className="tree-mini-btn"
            title="Reset Transform"
            onClick={() => {
              updateNodeTransform(primary.id, 'position', [0, 0, 0]);
              updateNodeTransform(primary.id, 'rotation', [0, 0, 0]);
              updateNodeTransform(primary.id, 'scale', [1, 1, 1]);
            }}
          >
            <RotateCcw size={11} />
          </button>
        </div>

        {(['position', 'rotation', 'scale'] as const).map((axis) => (
          <div className="vec3-row" key={axis}>
            <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize', fontSize: 11 }}>
              {axis}
            </span>
            <ScrubberField
              label="X"
              color="#ef4444"
              value={primary.transform[axis][0]}
              step={axis === 'rotation' ? 0.5 : 0.05}
              onChange={(v) => editVec3(axis, 0, v)}
            />
            <ScrubberField
              label="Y"
              color="#3ddc97"
              value={primary.transform[axis][1]}
              step={axis === 'rotation' ? 0.5 : 0.05}
              onChange={(v) => editVec3(axis, 1, v)}
            />
            <ScrubberField
              label="Z"
              color="#4f8cff"
              value={primary.transform[axis][2]}
              step={axis === 'rotation' ? 0.5 : 0.05}
              onChange={(v) => editVec3(axis, 2, v)}
            />
          </div>
        ))}
      </div>

      {/* LuBench Asset / Shader Info */}
      {(primary.luAsset || primary.shader) && (
        <div className="inspector-section">
          <div className="inspector-section-title">
            <span>LuBench Integration</span>
            <span className="asset-badge-lu">Native</span>
          </div>
          {primary.luAsset && (
            <div className="prop-row">
              <span>Source Asset</span>
              <span className="tree-tag" title={primary.luAsset.sourcePath}>
                {primary.luAsset.sourcePath}
              </span>
            </div>
          )}
          {primary.shader && (
            <>
              <div className="prop-row">
                <span>GLSL Shader: <strong>{primary.shader.name}</strong></span>
                <button
                  className="icon-btn"
                  onClick={() => updateNodePatch(primary.id, { shader: undefined }, 'Remove Shader')}
                >
                  Reset
                </button>
              </div>
              {Object.entries(primary.shader.uniforms ?? {}).map(([uKey, uVal]) => {
                if (typeof uVal === 'string' && /^#[0-9a-f]{3,6}$/i.test(uVal)) {
                  return (
                    <div className="prop-row" key={uKey}>
                      <code>{uKey}</code>
                      <input
                        type="color"
                        value={uVal}
                        onChange={(e) =>
                          updateNodePatch(primary.id, {
                            shader: {
                              ...primary.shader!,
                              uniforms: { ...primary.shader!.uniforms, [uKey]: e.target.value },
                            },
                          })
                        }
                      />
                    </div>
                  );
                }
                if (typeof uVal === 'number') {
                  return (
                    <div className="prop-row" key={uKey}>
                      <code>{uKey}</code>
                      <input
                        type="number"
                        step={0.1}
                        className="field-input"
                        style={{ width: 82 }}
                        value={uVal}
                        onChange={(e) =>
                          updateNodePatch(primary.id, {
                            shader: {
                              ...primary.shader!,
                              uniforms: {
                                ...primary.shader!.uniforms,
                                [uKey]: Number(e.target.value) || 0,
                              },
                            },
                          })
                        }
                      />
                    </div>
                  );
                }
                return null;
              })}
              {(() => {
                const glslCheck = checkGlslShaderCode(
                  primary.shader.vertexShader,
                  primary.shader.fragmentShader
                );
                return (
                  <div style={{ fontSize: 10, marginTop: 4, color: glslCheck.valid ? 'var(--accent-green)' : 'var(--accent-danger)' }}>
                    {glslCheck.valid
                      ? 'GLSL validated via LuminaEngine'
                      : `GLSL Error: ${glslCheck.errors[0] ?? 'Invalid shader'}`}
                  </div>
                );
              })()}
            </>
          )}
        </div>
      )}

      {/* Mesh PBR Material Inspector */}
      {primary.material && (
        <div className="inspector-section">
          <div className="inspector-section-title">
            <span>MeshRenderer · PBR Material</span>
            <span className="tree-tag">{primary.primitive ?? 'mesh'}</span>
          </div>
          <div className="prop-row">
            <span>Albedo</span>
            <input
              type="color"
              value={primary.material.color}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  material: { ...primary.material!, color: e.target.value },
                })
              }
            />
          </div>
          <div className="prop-row">
            <span>Roughness ({primary.material.roughness.toFixed(2)})</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={primary.material.roughness}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  material: { ...primary.material!, roughness: Number(e.target.value) },
                })
              }
            />
          </div>
          <div className="prop-row">
            <span>Metalness ({primary.material.metalness.toFixed(2)})</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={primary.material.metalness}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  material: { ...primary.material!, metalness: Number(e.target.value) },
                })
              }
            />
          </div>
          <div className="prop-row">
            <span>Emissive</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="color"
                value={primary.material.emissive}
                onChange={(e) =>
                  updateNodePatch(primary.id, {
                    material: { ...primary.material!, emissive: e.target.value },
                  })
                }
              />
              <input
                type="number"
                step={0.1}
                min={0}
                max={10}
                className="field-input"
                style={{ width: 56 }}
                value={primary.material.emissiveIntensity}
                onChange={(e) =>
                  updateNodePatch(primary.id, {
                    material: {
                      ...primary.material!,
                      emissiveIntensity: Number(e.target.value) || 0,
                    },
                  })
                }
              />
            </div>
          </div>
          <label className="prop-row" style={{ cursor: 'pointer' }}>
            <span>Wireframe</span>
            <input
              type="checkbox"
              checked={primary.material.wireframe}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  material: { ...primary.material!, wireframe: e.target.checked },
                })
              }
            />
          </label>
        </div>
      )}

      {/* Light Inspector */}
      {primary.light && (
        <div className="inspector-section">
          <div className="inspector-section-title">
            <span>Light ({primary.light.kind})</span>
          </div>
          <div className="prop-row">
            <span>Type</span>
            <select
              className="select-compact"
              value={primary.light.kind}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  light: {
                    ...primary.light!,
                    kind: e.target.value as 'directional' | 'point' | 'spot' | 'hemisphere',
                  },
                })
              }
            >
              <option value="directional">Directional</option>
              <option value="point">Point</option>
              <option value="spot">Spot</option>
              <option value="hemisphere">Hemisphere</option>
            </select>
          </div>
          <div className="prop-row">
            <span>Color</span>
            <input
              type="color"
              value={primary.light.color}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  light: { ...primary.light!, color: e.target.value },
                })
              }
            />
          </div>
          <div className="prop-row">
            <span>Intensity</span>
            <input
              type="number"
              step={0.1}
              min={0}
              className="field-input"
              style={{ width: 80 }}
              value={primary.light.intensity}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  light: { ...primary.light!, intensity: Number(e.target.value) || 0 },
                })
              }
            />
          </div>
          <label className="prop-row" style={{ cursor: 'pointer' }}>
            <span>Cast Shadows</span>
            <input
              type="checkbox"
              checked={primary.light.castShadow}
              onChange={(e) =>
                updateNodePatch(primary.id, {
                  light: { ...primary.light!, castShadow: e.target.checked },
                })
              }
            />
          </label>
        </div>
      )}

      {/* Dynamic LuminaEngine & User Script Components */}
      {primary.components.map((comp, idx) => {
        const schema =
          getComponentSchema(comp.type) ?? compiledScripts[comp.type]?.schema;
        return (
          <div className="inspector-section" key={comp.id}>
            <div
              className="inspector-section-title"
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  items: [
                    {
                      label: 'Reset',
                      onClick: () => {
                        const defaults = createDefaultComponentProps(comp.type);
                        for (const [k, v] of Object.entries(defaults)) {
                          updateComponentProp(primary.id, comp.id, k, v);
                        }
                      },
                    },
                    { type: 'separator' },
                    {
                      label: 'Move Up',
                      disabled: idx === 0,
                      onClick: () => moveComponentOrder(primary.id, comp.id, -1),
                    },
                    {
                      label: 'Move Down',
                      disabled: idx === primary.components.length - 1,
                      onClick: () => moveComponentOrder(primary.id, comp.id, 1),
                    },
                    { type: 'separator' },
                    {
                      label: 'Copy Component',
                      onClick: () => copyComponent(primary.id, comp.id),
                    },
                    {
                      label: 'Paste Component Values',
                      disabled: !componentClipboard,
                      onClick: () => pasteComponentToSelected(),
                    },
                    { type: 'separator' },
                    {
                      label: 'Remove Component',
                      danger: true,
                      onClick: () => removeComponent(primary.id, comp.id),
                    },
                  ],
                });
              }}
            >
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={comp.enabled}
                  onChange={() => toggleComponentEnabled(primary.id, comp.id)}
                />
                <span style={{ color: 'var(--text-main)' }}>{comp.type}</span>
              </label>

              <div style={{ display: 'flex', gap: 2 }}>
                {(comp.type === 'BoxCollider' ||
                  comp.type === 'SphereCollider' ||
                  comp.type === 'CapsuleCollider') && (
                  <button
                    className="icon-btn"
                    style={{ height: 19, padding: '0 5px', fontSize: 10 }}
                    title="Auto-fit collider bounds to GameObject scale"
                    onClick={() => {
                      const fitted = computeAutoFitColliderProps(
                        primary,
                        comp.type as 'BoxCollider' | 'SphereCollider' | 'CapsuleCollider'
                      );
                      for (const [k, v] of Object.entries(fitted)) {
                        updateComponentProp(primary.id, comp.id, k, v);
                      }
                    }}
                  >
                    Fit
                  </button>
                )}
                <button
                  className="tree-mini-btn"
                  title="Move Up"
                  disabled={idx === 0}
                  onClick={() => moveComponentOrder(primary.id, comp.id, -1)}
                >
                  <ArrowUp size={11} />
                </button>
                <button
                  className="tree-mini-btn"
                  title="Move Down"
                  disabled={idx === primary.components.length - 1}
                  onClick={() => moveComponentOrder(primary.id, comp.id, 1)}
                >
                  <ArrowDown size={11} />
                </button>
                <button
                  className="tree-mini-btn"
                  title="Copy Component Values"
                  onClick={() => copyComponent(primary.id, comp.id)}
                >
                  <Clipboard size={11} />
                </button>
                <button
                  className="tree-mini-btn"
                  title="Remove Component"
                  onClick={() => removeComponent(primary.id, comp.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>

            {schema ? (
              schema.fields.map((field) => {
                const rawVal = comp.props[field.key] ?? field.defaultValue;
                if (field.kind === 'boolean') {
                  return (
                    <label className="prop-row" key={field.key} style={{ cursor: 'pointer' }}>
                      <span>{field.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(rawVal)}
                        onChange={(e) =>
                          updateComponentProp(primary.id, comp.id, field.key, e.target.checked)
                        }
                      />
                    </label>
                  );
                }
                if (field.kind === 'enum') {
                  return (
                    <div className="prop-row" key={field.key}>
                      <span>{field.label}</span>
                      <select
                        className="select-compact"
                        value={String(rawVal ?? '')}
                        onChange={(e) =>
                          updateComponentProp(primary.id, comp.id, field.key, e.target.value)
                        }
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }
                if (field.kind === 'color') {
                  return (
                    <div className="prop-row" key={field.key}>
                      <span>{field.label}</span>
                      <input
                        type="color"
                        value={String(rawVal || '#ffffff')}
                        onChange={(e) =>
                          updateComponentProp(primary.id, comp.id, field.key, e.target.value)
                        }
                      />
                    </div>
                  );
                }
                if (field.kind === 'vec3') {
                  const tup: [number, number, number] = Array.isArray(rawVal)
                    ? [Number(rawVal[0]) || 0, Number(rawVal[1]) || 0, Number(rawVal[2]) || 0]
                    : [0, 0, 0];
                  return (
                    <div className="vec3-row" key={field.key}>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{field.label}</span>
                      {([0, 1, 2] as const).map((axisIdx) => (
                        <ScrubberField
                          key={axisIdx}
                          label={axisIdx === 0 ? 'X' : axisIdx === 1 ? 'Y' : 'Z'}
                          color={axisIdx === 0 ? '#ef4444' : axisIdx === 1 ? '#3ddc97' : '#4f8cff'}
                          value={tup[axisIdx]}
                          step={field.step ?? 0.1}
                          onChange={(v) => {
                            const next: [number, number, number] = [...tup];
                            next[axisIdx] = v;
                            updateComponentProp(primary.id, comp.id, field.key, next);
                          }}
                        />
                      ))}
                    </div>
                  );
                }
                if (field.kind === 'number') {
                  return (
                    <div className="prop-row" key={field.key}>
                      <span>{field.label}</span>
                      <input
                        type="number"
                        step={field.step ?? 0.1}
                        min={field.min}
                        max={field.max}
                        className="field-input"
                        style={{ width: 92 }}
                        value={Number(rawVal ?? 0)}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n)) {
                            updateComponentProp(primary.id, comp.id, field.key, n);
                          }
                        }}
                      />
                    </div>
                  );
                }
                return (
                  <div className="prop-row" key={field.key}>
                    <span>{field.label}</span>
                    <input
                      className="field-input"
                      style={{ width: 130 }}
                      value={String(rawVal ?? '')}
                      onChange={(e) =>
                        updateComponentProp(primary.id, comp.id, field.key, e.target.value)
                      }
                    />
                  </div>
                );
              })
            ) : (
              Object.entries(comp.props).map(([k, v]) => (
                <div className="prop-row" key={k}>
                  <span>{k}</span>
                  <input
                    className="field-input"
                    style={{ width: 110 }}
                    value={String(v ?? '')}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const parsed = typeof v === 'number' ? Number(raw) : raw;
                      updateComponentProp(primary.id, comp.id, k, parsed);
                    }}
                  />
                </div>
              ))
            )}
          </div>
        );
      })}

      {/* Add Component & Paste Component Controls */}
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button
          className="icon-btn primary"
          style={{ flex: 1, height: 30, fontWeight: 600 }}
          onClick={() => setAddCompOpen((o) => !o)}
        >
          <Plus size={13} />
          <span>Add Component</span>
        </button>

        {componentClipboard && (
          <button
            className="icon-btn"
            style={{ height: 30 }}
            title={`Paste ${componentClipboard.type}`}
            onClick={pasteComponentToSelected}
          >
            <ClipboardPaste size={13} />
            <span>Paste {componentClipboard.type}</span>
          </button>
        )}
      </div>

      {addCompOpen && (
        <div className="inspector-section" style={{ marginTop: 8 }}>
          <div className="search-input-wrap" style={{ marginBottom: 6 }}>
            <Search size={11} style={{ color: 'var(--text-muted)' }} />
            <input
              className="search-input"
              autoFocus
              placeholder="Search LuminaEngine components..."
              value={compSearch}
              onChange={(e) => setCompSearch(e.target.value)}
            />
          </div>
          <div style={{ maxHeight: 200, overflow: 'auto' }}>
            {filteredSchemas.map((schema) => (
              <button
                key={schema.type}
                className="menu-item"
                onClick={() => {
                  addComponentToSelected(schema.type);
                  setAddCompOpen(false);
                  setCompSearch('');
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{schema.type}</div>
                  <div style={{ fontSize: 10, opacity: 0.7 }}>{schema.description}</div>
                </div>
                <span className="menu-shortcut">{schema.category}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  );
};
