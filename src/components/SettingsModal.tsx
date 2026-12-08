import React from 'react';
import { X } from 'lucide-react';
import type { LanguageCode, ThemeMode } from '../core/types';
import { useEditorStore } from '../store/useEditorStore';
import { getTranslations } from '../utils/i18n';

export const SettingsModal: React.FC = () => {
  const open = useEditorStore((s) => s.settingsOpen);
  const settings = useEditorStore((s) => s.settings);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const updateSettings = useEditorStore((s) => s.updateSettings);

  if (!open) return null;
  const t = getTranslations(settings.language);

  return (
    <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="hub-header" style={{ padding: '12px 16px' }}>
          <strong>{t.settingsModal.title}</strong>
          <button className="icon-btn" onClick={() => setSettingsOpen(false)}>
            <X size={13} />
          </button>
        </div>

        <div style={{ padding: 16 }}>
          <div className="inspector-section">
            <div className="inspector-section-title">{t.settingsModal.appearance}</div>
            <div className="form-group">
              <label className="form-label">{t.settingsModal.theme}</label>
              <select
                className="select-compact"
                style={{ width: '100%', height: 30 }}
                value={settings.theme}
                onChange={(e) => updateSettings({ theme: e.target.value as ThemeMode })}
              >
                <option value="dark">{t.settingsModal.dark}</option>
                <option value="light">{t.settingsModal.light}</option>
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">{t.settingsModal.language}</label>
              <select
                className="select-compact"
                style={{ width: '100%', height: 30 }}
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as LanguageCode })}
              >
                <option value="en">English (EN)</option>
                <option value="ru">Русский (RU)</option>
                <option value="de">Deutsch (DE)</option>
              </select>
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-section-title">{t.settingsModal.ecosystem}</div>
            <div className="form-group">
              <label className="form-label">{t.settingsModal.lubenchPath}</label>
              <input
                className="field-input"
                style={{ height: 28 }}
                placeholder="C:\Program Files\LuBench\LuBench.exe"
                value={settings.lubenchPath}
                onChange={(e) => updateSettings({ lubenchPath: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">{t.settingsModal.luminaHubPath}</label>
              <input
                className="field-input"
                style={{ height: 28 }}
                placeholder="C:\Program Files\LuminaHub\LuminaHub.exe"
                value={settings.luminaHubPath}
                onChange={(e) => updateSettings({ luminaHubPath: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">{t.settingsModal.liveLinkUrl}</label>
              <input
                className="field-input"
                style={{ height: 28 }}
                value={settings.liveLinkUrl}
                onChange={(e) => updateSettings({ liveLinkUrl: e.target.value })}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.autoSaveEnabled}
                onChange={(e) => updateSettings({ autoSaveEnabled: e.target.checked })}
              />
              <span>{t.settingsModal.autoSave}</span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="icon-btn primary" onClick={() => setSettingsOpen(false)}>
              {t.settingsModal.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

