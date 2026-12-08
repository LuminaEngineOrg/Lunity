import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  FileCode2,
  Play,
  Plus,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  generateComponentTemplate,
  LUMINA_AUTOCOMPLETE_ITEMS,
} from '../../core/scriptRuntime';
import { useEditorStore } from '../../store/useEditorStore';

export const ScriptEditorPanel: React.FC = () => {
  const projectEntries = useEditorStore((s) => s.projectEntries);
  const activeScriptPath = useEditorStore((s) => s.activeScriptPath);
  const scriptDrafts = useEditorStore((s) => s.scriptDrafts);
  const compiledScripts = useEditorStore((s) => s.compiledScripts);
  const activeProject = useEditorStore((s) => s.activeProject);

  const openScriptFile = useEditorStore((s) => s.openScriptFile);
  const setScriptDraft = useEditorStore((s) => s.setScriptDraft);
  const saveAndCompileScript = useEditorStore((s) => s.saveAndCompileScript);
  const createNewScript = useEditorStore((s) => s.createNewScript);
  const addComponentToSelected = useEditorStore((s) => s.addComponentToSelected);

  const [creatingName, setCreatingName] = useState(false);
  const [newScriptName, setNewScriptName] = useState('PlayerController');
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scriptFiles = useMemo(
    () =>
      projectEntries.filter(
        (e) => !e.isDir && (e.extension === 'ts' || e.extension === 'js' || e.extension === 'mjs')
      ),
    [projectEntries]
  );

  // Auto-open the first script if none is open yet
  useEffect(() => {
    if (!activeScriptPath && scriptFiles.length > 0) {
      void openScriptFile(scriptFiles[0].relPath);
    }
  }, [activeScriptPath, scriptFiles, openScriptFile]);

  const currentSource = activeScriptPath ? scriptDrafts[activeScriptPath] ?? '' : '';
  const compiled = useMemo(
    () =>
      activeScriptPath
        ? Object.values(compiledScripts).find((c) => c.relPath === activeScriptPath) ?? null
        : null,
    [activeScriptPath, compiledScripts]
  );

  const lineCount = Math.max(1, currentSource.split('\n').length);

  const insertSnippet = (snippet: string) => {
    if (!activeScriptPath) return;
    const ta = textareaRef.current;
    if (!ta) {
      setScriptDraft(activeScriptPath, `${currentSource}\n${snippet}`);
      setAutocompleteOpen(false);
      return;
    }
    const start = ta.selectionStart ?? currentSource.length;
    const end = ta.selectionEnd ?? currentSource.length;
    const next = currentSource.slice(0, start) + snippet + currentSource.slice(end);
    setScriptDraft(activeScriptPath, next);
    setAutocompleteOpen(false);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = start + snippet.length;
    });
  };

  const handleCreateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newScriptName.trim().replace(/\.(ts|js)$/i, '');
    if (!clean) return;
    await createNewScript(clean, generateComponentTemplate(clean));
    setCreatingName(false);
    setNewScriptName('NewBehavior');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div className="panel-toolbar" style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            className="icon-btn primary"
            disabled={!activeProject}
            onClick={() => setCreatingName((v) => !v)}
          >
            <Plus size={12} />
            <span>New Script</span>
          </button>

          <button
            className="icon-btn primary"
            disabled={!activeScriptPath}
            onClick={() => activeScriptPath && void saveAndCompileScript(activeScriptPath)}
            title="Save, Transpile TS & Hot-Reload into LuminaEngine (Ctrl+S)"
          >
            <Save size={12} />
            <span>Compile &amp; Hot-Reload</span>
          </button>

          {compiled && !compiled.error && (
            <button
              className="icon-btn"
              onClick={() => addComponentToSelected(compiled.className)}
              title={`Attach ${compiled.className} to selected GameObject`}
            >
              <Play size={11} />
              <span>Attach {compiled.className}</span>
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className={`icon-btn ${autocompleteOpen ? 'primary' : ''}`}
            onClick={() => setAutocompleteOpen((o) => !o)}
            title="LuminaEngine API Autocomplete (Ctrl+Space)"
          >
            <Sparkles size={12} />
            <span>API Snippets</span>
          </button>

          {compiled && (
            <span className={`chip ${compiled.error ? '' : 'accent'}`}>
              {compiled.error ? (
                <>
                  <XCircle size={11} style={{ color: 'var(--accent-danger)' }} /> Error
                </>
              ) : (
                <>
                  <CheckCircle2 size={11} style={{ color: 'var(--accent-green)' }} />{' '}
                  {compiled.className} ({compiled.schema.fields.length} props)
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {creatingName && (
        <form
          onSubmit={handleCreateScript}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 8px',
            background: 'var(--bg-root)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Scripts/</span>
          <input
            className="field-input"
            style={{ width: 180 }}
            autoFocus
            value={newScriptName}
            onChange={(e) => setNewScriptName(e.target.value)}
            placeholder="ComponentName"
          />
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>.ts</span>
          <button type="submit" className="icon-btn primary">
            Create
          </button>
          <button type="button" className="icon-btn" onClick={() => setCreatingName(false)}>
            Cancel
          </button>
        </form>
      )}

      <div className="script-ide-split">
        {/* Left Script File List */}
        <aside className="script-list-pane">
          <div className="menu-section-label">Project Scripts</div>
          {scriptFiles.length === 0 ? (
            <div style={{ padding: 8, color: 'var(--text-muted)', fontSize: 11 }}>
              No scripts yet. Click New Script to generate a LuminaEngine Component.
            </div>
          ) : (
            scriptFiles.map((f) => (
              <div
                key={f.relPath}
                className={`tree-row ${activeScriptPath === f.relPath ? 'selected' : ''}`}
                onClick={() => void openScriptFile(f.relPath)}
              >
                <div className="tree-row-main">
                  <FileCode2 size={12} style={{ color: 'var(--accent)' }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</span>
                </div>
              </div>
            ))
          )}
        </aside>

        {/* Right Code Editor + Gutter + Diagnostics */}
        <div className="script-editor-pane">
          {activeScriptPath ? (
            <>
              <div className="script-code-area">
                <div className="script-gutter" aria-hidden="true">
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i + 1}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  ref={textareaRef}
                  className="script-textarea"
                  spellCheck={false}
                  value={currentSource}
                  onChange={(e) => setScriptDraft(activeScriptPath, e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
                      e.preventDefault();
                      setAutocompleteOpen((o) => !o);
                    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault();
                      void saveAndCompileScript(activeScriptPath);
                    } else if (e.key === 'Tab') {
                      e.preventDefault();
                      insertSnippet('  ');
                    }
                  }}
                />

                {autocompleteOpen && (
                  <div className="script-autocomplete-popover">
                    <div className="menu-section-label">@lumina-engine/core API</div>
                    {LUMINA_AUTOCOMPLETE_ITEMS.map((item) => (
                      <button
                        key={item.label}
                        className="menu-item"
                        onClick={() => insertSnippet(item.label)}
                      >
                        <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                          {item.label}
                        </code>
                        <span className="menu-shortcut">{item.detail}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {compiled?.error && (
                <div className="script-error-bar">
                  <XCircle size={13} />
                  <span>Compile Error: {compiled.error}</span>
                </div>
              )}
            </>
          ) : (
            <div className="viewport-stage">
              <Code2 size={28} style={{ color: 'var(--accent)', marginBottom: 8 }} />
              <div style={{ color: 'var(--text-muted)' }}>
                Select or create a TypeScript / JavaScript Component to edit.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

