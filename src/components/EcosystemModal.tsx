import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  GitBranch,
  Package,
  Plug,
  Puzzle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DEFAULT_PLUGINS,
  OFFICIAL_PACKAGES,
  scanProjectHealth,
  type LunityEditorPlugin,
} from '../core/ecosystemTools';
import { isTauriRuntime } from '../core/projectFs';
import { useEditorStore } from '../store/useEditorStore';

export const EcosystemModal: React.FC = () => {
  const open = useEditorStore((s) => s.ecosystemModalOpen);
  const scene = useEditorStore((s) => s.scene);
  const projectEntries = useEditorStore((s) => s.projectEntries);
  const compiledScripts = useEditorStore((s) => s.compiledScripts);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setEcosystemModalOpen = useEditorStore((s) => s.setEcosystemModalOpen);
  const log = useEditorStore((s) => s.log);

  const [tab, setTab] = useState<'mcp' | 'plugins' | 'health'>('mcp');
  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpPort, setMcpPort] = useState(47831);
  const [plugins, setPlugins] = useState<LunityEditorPlugin[]>(DEFAULT_PLUGINS);

  const healthIssues = useMemo(
    () => scanProjectHealth(scene, projectEntries, compiledScripts),
    [scene, projectEntries, compiledScripts]
  );

  if (!open) return null;

  const toggleMcp = async () => {
    if (!isTauriRuntime()) {
      setMcpRunning((r) => !r);
      log(
        'info',
        `MCP Server preview toggled (run in Tauri desktop app for live TCP listener on http://127.0.0.1:${mcpPort}/mcp)`,
        'Lunity.MCP'
      );
      return;
    }
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      if (mcpRunning) {
        await invoke('mcp_stop');
        setMcpRunning(false);
        log('info', 'Stopped Lunity MCP HTTP Server', 'Lunity.MCP');
      } else {
        await invoke('mcp_sync_state', {
          snapshot: {
            project: activeProject?.name ?? null,
            scene: scene.name,
            nodeCount: scene.nodes.length,
            nodes: scene.nodes.map((n) => ({
              id: n.id,
              name: n.name,
              tag: n.tag,
              position: n.transform.position,
              components: n.components.map((c) => c.type),
            })),
          },
        });
        await invoke('mcp_start', { port: mcpPort });
        setMcpRunning(true);
        log('info', `Started Lunity MCP HTTP Server at http://127.0.0.1:${mcpPort}/mcp`, 'Lunity.MCP');
      }
    } catch (err) {
      log('error', String(err), 'Lunity.MCP');
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setEcosystemModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(800px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Puzzle size={16} style={{ color: 'var(--accent)' }} />
            <strong>Extensions, AI MCP Server, Package Manager &amp; Project Health</strong>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              className={`icon-btn ${tab === 'mcp' ? 'primary' : ''}`}
              onClick={() => setTab('mcp')}
            >
              <Bot size={12} />
              <span>AI MCP Server</span>
            </button>
            <button
              className={`icon-btn ${tab === 'plugins' ? 'primary' : ''}`}
              onClick={() => setTab('plugins')}
            >
              <Package size={12} />
              <span>Plugins &amp; Packages</span>
            </button>
            <button
              className={`icon-btn ${tab === 'health' ? 'primary' : ''}`}
              onClick={() => setTab('health')}
            >
              <ShieldCheck size={12} />
              <span>Health ({healthIssues.length})</span>
            </button>
            <button className="icon-btn" onClick={() => setEcosystemModalOpen(false)}>
              <X size={13} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16, maxHeight: '76vh', overflow: 'auto' }}>
          {tab === 'mcp' && (
            <>
              <div className="inspector-section">
                <div className="inspector-section-title">
                  <span>Embedded Rust HTTP MCP Server</span>
                  <span className={`chip ${mcpRunning ? 'accent' : ''}`}>
                    {mcpRunning ? 'Running' : 'Stopped'}
                  </span>
                </div>
                <div className="form-row" style={{ alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Port:</span>
                  <input
                    type="number"
                    className="field-input"
                    style={{ width: 90 }}
                    value={mcpPort}
                    onChange={(e) => setMcpPort(Number(e.target.value) || 47831)}
                  />
                  <button className="icon-btn primary" onClick={() => void toggleMcp()}>
                    <Plug size={12} />
                    <span>{mcpRunning ? 'Stop MCP Server' : 'Start MCP Server'}</span>
                  </button>
                </div>
                <pre
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 6,
                    background: 'var(--bg-code)',
                    color: 'var(--text-code)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                  }}
                >
                  {JSON.stringify(
                    {
                      mcpServers: {
                        lunity: { url: `http://127.0.0.1:${mcpPort}/mcp` },
                      },
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </>
          )}

          {tab === 'plugins' && (
            <>
              <div className="inspector-section">
                <div className="inspector-section-title">Installed Packages (@lumina-engine/*)</div>
                {OFFICIAL_PACKAGES.map((pkg) => (
                  <div className="recent-card" key={pkg.id} style={{ padding: '8px 10px' }}>
                    <div>
                      <strong>{pkg.name}</strong>{' '}
                      <code style={{ fontSize: 10, color: 'var(--text-muted)' }}>{pkg.id}@{pkg.version}</code>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{pkg.description}</div>
                    </div>
                    <span className="chip accent">Installed</span>
                  </div>
                ))}
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">Editor Plugins</div>
                {plugins.map((pl) => (
                  <div className="recent-card" key={pl.id} style={{ padding: '8px 10px' }}>
                    <div>
                      <strong>{pl.name}</strong> <span className="tree-tag">v{pl.version}</span>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{pl.description}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={pl.enabled}
                      onChange={() =>
                        setPlugins((prev) =>
                          prev.map((x) => (x.id === pl.id ? { ...x, enabled: !x.enabled } : x))
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'health' && (
            <>
              <div className="inspector-section">
                <div className="inspector-section-title">
                  <span>Missing Script / Missing Asset Scanner</span>
                  <span className="chip">{healthIssues.length} issue(s)</span>
                </div>
                {healthIssues.length === 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-green)' }}>
                    <CheckCircle2 size={15} />
                    <span>All scene scripts, prefabs, LuBench assets, and transforms are healthy!</span>
                  </div>
                ) : (
                  healthIssues.map((iss) => (
                    <div className="recent-card" key={iss.id} style={{ padding: '8px 10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertTriangle
                          size={14}
                          style={{
                            color: iss.severity === 'error' ? 'var(--accent-danger)' : 'var(--accent-warn)',
                          }}
                        />
                        <div>
                          <strong>{iss.target}</strong> <span className="chip">{iss.category}</span>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{iss.message}</div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="inspector-section" style={{ marginBottom: 0 }}>
                <div className="inspector-section-title">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <GitBranch size={12} />
                    Git &amp; Diff-Friendly Project Formats
                  </span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  All Lunity formats (<code>.luscene</code>, <code>.luprefab.json</code>,{' '}
                  <code>.meta</code>, <code>.luinput.json</code>, <code>.luui.json</code>) use
                  pretty-printed deterministic JSON designed for clean Git diffs &amp; team merges.
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
