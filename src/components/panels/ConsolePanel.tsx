import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Info,
  Layers,
  PauseCircle,
  Search,
  Trash2,
} from 'lucide-react';
import type { ConsoleLogEntry, ConsoleLogLevel } from '../../core/types';
import { useEditorStore } from '../../store/useEditorStore';

export const ConsolePanel: React.FC = () => {
  const logs = useEditorStore((s) => s.logs);
  const consolePrefs = useEditorStore((s) => s.consolePrefs);
  const clearLogs = useEditorStore((s) => s.clearLogs);
  const setConsolePrefs = useEditorStore((s) => s.setConsolePrefs);

  const [search, setSearch] = useState('');
  const [showLevels, setShowLevels] = useState<Record<ConsoleLogLevel, boolean>>({
    info: true,
    warn: true,
    error: true,
  });
  const [selectedLog, setSelectedLog] = useState<ConsoleLogEntry | null>(null);

  const counts = useMemo(() => {
    let info = 0;
    let warn = 0;
    let error = 0;
    for (const l of logs) {
      if (l.level === 'info') info += l.count;
      else if (l.level === 'warn') warn += l.count;
      else error += l.count;
    }
    return { info, warn, error };
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = logs.filter((entry) => {
      if (!showLevels[entry.level]) return false;
      if (q && !entry.message.toLowerCase().includes(q) && !entry.source.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (!consolePrefs.collapse) return list;

    const map = new Map<string, ConsoleLogEntry>();
    for (const entry of list) {
      const key = `${entry.level}|${entry.source}|${entry.message}`;
      const existing = map.get(key);
      if (existing) {
        map.set(key, {
          ...existing,
          count: existing.count + entry.count,
          timestamp: entry.timestamp,
        });
      } else {
        map.set(key, { ...entry });
      }
    }
    return Array.from(map.values());
  }, [logs, search, showLevels, consolePrefs.collapse]);

  const iconForLevel = (level: ConsoleLogLevel) => {
    if (level === 'error') return <AlertCircle size={12} style={{ color: 'var(--accent-danger)' }} />;
    if (level === 'warn') return <AlertTriangle size={12} style={{ color: 'var(--accent-warn)' }} />;
    return <Info size={12} style={{ color: 'var(--accent)' }} />;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div className="panel-toolbar" style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="icon-btn" onClick={clearLogs} title="Clear Console">
            <Trash2 size={12} />
            <span>Clear</span>
          </button>
          <button
            className={`icon-btn ${consolePrefs.collapse ? 'primary' : ''}`}
            onClick={() => setConsolePrefs({ collapse: !consolePrefs.collapse })}
            title="Collapse duplicate log messages"
          >
            <Layers size={12} />
            <span>Collapse</span>
          </button>
          <button
            className={`icon-btn ${consolePrefs.clearOnPlay ? 'primary' : ''}`}
            onClick={() => setConsolePrefs({ clearOnPlay: !consolePrefs.clearOnPlay })}
            title="Clear Console automatically when entering Play Mode"
          >
            <span>Clear on Play</span>
          </button>
          <button
            className={`icon-btn ${consolePrefs.errorPause ? 'primary' : ''}`}
            onClick={() => setConsolePrefs({ errorPause: !consolePrefs.errorPause })}
            title="Pause Play Mode automatically on runtime error"
          >
            <PauseCircle size={12} />
            <span>Error Pause</span>
          </button>
        </div>

        <div className="search-input-wrap" style={{ maxWidth: 220 }}>
          <Search size={11} style={{ color: 'var(--text-muted)' }} />
          <input
            className="search-input"
            placeholder="Filter logs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className={`icon-btn ${showLevels.info ? 'primary' : ''}`}
            onClick={() => setShowLevels((s) => ({ ...s, info: !s.info }))}
          >
            <Info size={11} />
            <span>{counts.info}</span>
          </button>
          <button
            className={`icon-btn ${showLevels.warn ? 'primary' : ''}`}
            onClick={() => setShowLevels((s) => ({ ...s, warn: !s.warn }))}
          >
            <AlertTriangle size={11} />
            <span>{counts.warn}</span>
          </button>
          <button
            className={`icon-btn ${showLevels.error ? 'primary' : ''}`}
            onClick={() => setShowLevels((s) => ({ ...s, error: !s.error }))}
          >
            <AlertCircle size={11} />
            <span>{counts.error}</span>
          </button>
        </div>
      </div>

      <div className="panel-content" style={{ padding: 0 }}>
        {filtered.map((entry) => (
          <div
            className={`console-row ${entry.level} ${selectedLog?.id === entry.id ? 'selected-log' : ''}`}
            key={entry.id}
            style={{ cursor: 'pointer' }}
            onClick={() => setSelectedLog(entry)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              {iconForLevel(entry.level)}
              <strong>[{entry.source}]</strong>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {entry.message}
              </span>
            </span>
            <span style={{ opacity: 0.72, flexShrink: 0, display: 'inline-flex', gap: 6 }}>
              {entry.count > 1 && <span className="chip">×{entry.count}</span>}
              <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
            </span>
          </div>
        ))}
      </div>

      {selectedLog && (
        <div className="console-detail-pane">
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            [{selectedLog.source}] · {selectedLog.level.toUpperCase()} ·{' '}
            {new Date(selectedLog.timestamp).toLocaleString()}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', color: 'var(--text-code)' }}>
            {selectedLog.message}
          </div>
        </div>
      )}
    </div>
  );
};

