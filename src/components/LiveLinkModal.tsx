import React from 'react';
import {
  CheckCircle2,
  HardDriveDownload,
  Plug,
  PlugZap,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { SAMPLE_LUBENCH_CRATE_ASSET } from '../core/luBenchBridge';
import { useEditorStore } from '../store/useEditorStore';

export const LiveLinkModal: React.FC = () => {
  const open = useEditorStore((s) => s.liveLinkModalOpen);
  const status = useEditorStore((s) => s.liveLinkStatus);
  const history = useEditorStore((s) => s.liveLinkHistory);
  const settings = useEditorStore((s) => s.settings);
  const activeProject = useEditorStore((s) => s.activeProject);

  const setLiveLinkModalOpen = useEditorStore((s) => s.setLiveLinkModalOpen);
  const updateSettings = useEditorStore((s) => s.updateSettings);
  const connectLiveLink = useEditorStore((s) => s.connectLiveLink);
  const disconnectLiveLink = useEditorStore((s) => s.disconnectLiveLink);
  const receiveLiveLinkPayload = useEditorStore((s) => s.receiveLiveLinkPayload);
  const revertLiveLinkEntry = useEditorStore((s) => s.revertLiveLinkEntry);
  const bakeLiveLinkToDisk = useEditorStore((s) => s.bakeLiveLinkToDisk);

  if (!open) return null;

  const handleSimulatePush = () => {
    const colors = ['#38bdf8', '#f97316', '#a855f7', '#3ddc97'];
    const pick = colors[history.length % colors.length];
    receiveLiveLinkPayload({
      type: 'asset:update',
      assetId: SAMPLE_LUBENCH_CRATE_ASSET.id,
      sourcePath: 'Assets/Models/LuminaCrate.luasset.json',
      data: {
        ...SAMPLE_LUBENCH_CRATE_ASSET,
        material: {
          ...SAMPLE_LUBENCH_CRATE_ASSET.material,
          color: pick,
          emissive: pick,
          emissiveIntensity: 0.35,
        },
      },
    });
  };

  return (
    <div className="modal-backdrop" onClick={() => setLiveLinkModalOpen(false)}>
      <div
        className="settings-modal"
        style={{ width: 'min(680px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PlugZap size={16} style={{ color: status === 'connected' ? 'var(--accent-green)' : 'var(--accent)' }} />
            <strong>LuBench Live Link</strong>
            <span className={`chip ${status === 'connected' ? 'accent' : ''}`}>{status}</span>
          </div>
          <button className="icon-btn" onClick={() => setLiveLinkModalOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16 }}>
          <div className="inspector-section">
            <div className="inspector-section-title">WebSocket Endpoint (LuBench Studio)</div>
            <div className="form-row">
              <input
                className="field-input"
                style={{ height: 30, flex: 1 }}
                value={settings.liveLinkUrl}
                onChange={(e) => updateSettings({ liveLinkUrl: e.target.value })}
              />
              {status === 'connected' || status === 'connecting' ? (
                <button className="icon-btn" style={{ height: 30 }} onClick={disconnectLiveLink}>
                  <Plug size={13} />
                  <span>Disconnect</span>
                </button>
              ) : (
                <button
                  className="icon-btn primary"
                  style={{ height: 30 }}
                  onClick={connectLiveLink}
                >
                  <PlugZap size={13} />
                  <span>Connect</span>
                </button>
              )}
              <button
                className="icon-btn"
                style={{ height: 30 }}
                title="Simulate an incoming LuBench Live Link asset update"
                onClick={handleSimulatePush}
              >
                <Sparkles size={13} />
                <span>Test Push</span>
              </button>
            </div>
            <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
              Compatible with <strong>LuBench</strong> Rust RFC 6455 Live Link server
              (<code>ws://127.0.0.1:47822</code>) and <strong>LuminaEngine</strong>{' '}
              <code>LiveLinkClient</code> messages (<code>asset:update</code>,{' '}
              <code>material:update</code>, <code>shader:update</code>,{' '}
              <code>environment:update</code>).
            </div>
          </div>

          <div className="inspector-section" style={{ marginBottom: 0 }}>
            <div className="inspector-section-title">
              <span>Live Sync History ({history.length})</span>
            </div>

            {history.length === 0 ? (
              <div style={{ padding: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                No Live Link updates received yet. Connect to a running LuBench session or click{' '}
                <strong>Test Push</strong>.
              </div>
            ) : (
              <div style={{ maxHeight: 260, overflow: 'auto' }}>
                {history.map((item) => (
                  <div className="recent-card" key={item.id} style={{ padding: '8px 10px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <CheckCircle2 size={12} style={{ color: 'var(--accent-green)' }} />
                        <strong>{item.target}</strong>
                        <span className="chip">{item.type}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        {item.summary} · {new Date(item.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        className="icon-btn"
                        disabled={!activeProject}
                        title="Write live update to project disk/assets"
                        onClick={() => void bakeLiveLinkToDisk(item.id)}
                      >
                        <HardDriveDownload size={12} />
                        <span>Bake</span>
                      </button>
                      <button
                        className="icon-btn"
                        title="Revert this Live Link override"
                        onClick={() => revertLiveLinkEntry(item.id)}
                      >
                        <RotateCcw size={12} />
                        <span>Revert</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

