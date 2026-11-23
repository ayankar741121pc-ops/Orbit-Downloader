import React, { useState, useEffect } from 'react';
import { CustomTemplate, AppSettings } from '../types';
import { getTemplates, createTemplate, deleteTemplate } from '../services/api';
import { X, Plus, Trash2, CheckCircle2, Bookmark } from 'lucide-react';

interface AdvancedSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  appSettings: AppSettings;
  onSaveAppSettings: (settings: AppSettings) => void;
  onApplyTemplate?: (template: CustomTemplate) => void;
}

export const AdvancedSettingsModal: React.FC<AdvancedSettingsModalProps> = ({
  isOpen,
  onClose,
  appSettings,
  onSaveAppSettings,
  onApplyTemplate,
}) => {
  const [activeCategory, setActiveCategory] = useState<'general' | 'network' | 'subtitles' | 'templates'>('general');
  const [settings, setSettings] = useState<AppSettings>(appSettings);
  const [templates, setTemplates] = useState<CustomTemplate[]>([]);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDesc, setNewTemplateDesc] = useState('');
  const [newTemplateMode, setNewTemplateMode] = useState<'video' | 'audio' | 'thumbnail'>('video');

  useEffect(() => {
    if (isOpen) {
      setSettings(appSettings);
      getTemplates().then(setTemplates).catch(console.error);
    }
  }, [isOpen, appSettings]);

  if (!isOpen) return null;

  const handleSave = () => {
    onSaveAppSettings(settings);
    onClose();
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;

    try {
      const created = await createTemplate({
        name: newTemplateName.trim(),
        description: newTemplateDesc.trim() || undefined,
        mode: newTemplateMode,
        options: {
          quality_preset: settings.defaultVideoQuality,
          container: settings.defaultVideoContainer,
          embed_metadata: settings.embedMetadata,
        },
      });
      setTemplates([...templates, created]);
      setNewTemplateName('');
      setNewTemplateDesc('');
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteTemplate(id);
      setTemplates(templates.filter((t) => t.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Bookmark size={18} />
            <h3 className="modal-title">Advanced Settings & Templates</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Category switcher */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-input)',
            padding: '0 1rem',
            gap: '0.5rem',
            overflowX: 'auto',
          }}
        >
          <button
            type="button"
            className={`nav-btn ${activeCategory === 'general' ? 'active' : ''}`}
            onClick={() => setActiveCategory('general')}
            style={{ borderRadius: 0, borderBottom: activeCategory === 'general' ? '2px solid #ffffff' : 'none' }}
          >
            General & Media
          </button>
          <button
            type="button"
            className={`nav-btn ${activeCategory === 'network' ? 'active' : ''}`}
            onClick={() => setActiveCategory('network')}
            style={{ borderRadius: 0, borderBottom: activeCategory === 'network' ? '2px solid #ffffff' : 'none' }}
          >
            Network & Engine
          </button>
          <button
            type="button"
            className={`nav-btn ${activeCategory === 'templates' ? 'active' : ''}`}
            onClick={() => setActiveCategory('templates')}
            style={{ borderRadius: 0, borderBottom: activeCategory === 'templates' ? '2px solid #ffffff' : 'none' }}
          >
            Saved Templates ({templates.length})
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {activeCategory === 'general' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="settings-grid">
                <div className="field-group">
                  <label className="field-label">Default Mode</label>
                  <select
                    className="select-input"
                    value={settings.defaultMode}
                    onChange={(e) => setSettings({ ...settings, defaultMode: e.target.value as any })}
                  >
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                    <option value="thumbnail">Thumbnail</option>
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Default Video Quality</label>
                  <select
                    className="select-input"
                    value={settings.defaultVideoQuality}
                    onChange={(e) => setSettings({ ...settings, defaultVideoQuality: e.target.value as any })}
                  >
                    <option value="normal">Normal (1080p Balanced)</option>
                    <option value="best">Best Available</option>
                    <option value="2160p">2160p (4K)</option>
                    <option value="1080p">1080p (Full HD)</option>
                    <option value="720p">720p (HD)</option>
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Default Video Container</label>
                  <select
                    className="select-input"
                    value={settings.defaultVideoContainer}
                    onChange={(e) => setSettings({ ...settings, defaultVideoContainer: e.target.value })}
                  >
                    <option value="mp4">MP4</option>
                    <option value="mkv">MKV</option>
                    <option value="webm">WebM</option>
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Default Audio Format</label>
                  <select
                    className="select-input"
                    value={settings.defaultAudioFormat}
                    onChange={(e) => setSettings({ ...settings, defaultAudioFormat: e.target.value })}
                  >
                    <option value="mp3">MP3</option>
                    <option value="m4a">M4A</option>
                    <option value="opus">OPUS</option>
                  </select>
                </div>
              </div>

              <div
                className="checkbox-row"
                onClick={() => setSettings({ ...settings, embedMetadata: !settings.embedMetadata })}
              >
                <div className="checkbox-label">
                  <span className="checkbox-title">Embed Media Metadata by Default</span>
                  <span className="checkbox-desc">Attach title, artist, and chapters automatically</span>
                </div>
                <div className={`custom-switch ${settings.embedMetadata ? 'checked' : ''}`}>
                  <div className="switch-knob" />
                </div>
              </div>

              <div
                className="checkbox-row"
                onClick={() => setSettings({ ...settings, embedArtwork: !settings.embedArtwork })}
              >
                <div className="checkbox-label">
                  <span className="checkbox-title">Embed Artwork into Audio by Default</span>
                  <span className="checkbox-desc">Tags MP3/M4A with video thumbnail cover art</span>
                </div>
                <div className={`custom-switch ${settings.embedArtwork ? 'checked' : ''}`}>
                  <div className="switch-knob" />
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'network' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="settings-grid">
                <div className="field-group">
                  <label className="field-label">Concurrent Fragments</label>
                  <select
                    className="select-input"
                    value={settings.concurrentFragments}
                    onChange={(e) => setSettings({ ...settings, concurrentFragments: Number(e.target.value) })}
                  >
                    <option value="1">1 (Single Stream - Safe)</option>
                    <option value="2">2 Concurrent Connections</option>
                    <option value="4">4 Concurrent Fragments (Default)</option>
                    <option value="8">8 Concurrent Fragments (Fast)</option>
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Max Engine Concurrent Tasks</label>
                  <select
                    className="select-input"
                    value={settings.maxConcurrentDownloads}
                    onChange={(e) => setSettings({ ...settings, maxConcurrentDownloads: Number(e.target.value) })}
                  >
                    <option value="1">1 Task</option>
                    <option value="2">2 Simultaneous Tasks</option>
                    <option value="3">3 Simultaneous Tasks (Recommended)</option>
                    <option value="5">5 Simultaneous Tasks</option>
                  </select>
                </div>
              </div>

              <div className="notice-box">
                <strong>Storage Policy Notice:</strong> Server jobs reside in isolated sandbox folders. The backend automatically cleans jobs older than 2 hours to avoid disk storage exhaustion.
              </div>
            </div>
          )}

          {activeCategory === 'templates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Seal-inspired structured templates allow switching between validated presets (e.g., 320k MP3 audio, 4K archival video, or lossless thumbnail extraction) in one click without risk of command injection.
              </div>

              {/* Template list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.75rem 1rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{tpl.name}</span>
                        <span className="meta-chip">{tpl.mode.toUpperCase()}</span>
                      </div>
                      {tpl.description && (
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          {tpl.description}
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      {onApplyTemplate && (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => {
                            onApplyTemplate(tpl);
                            onClose();
                          }}
                          style={{ fontSize: '0.72rem', minHeight: '30px', padding: '0 8px' }}
                        >
                          Apply Preset
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        title="Delete template"
                        style={{ minHeight: '30px', padding: '0 8px' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Create new template form */}
              <form
                onSubmit={handleCreateTemplate}
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
                  Create New Preset Template
                </span>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.65rem' }}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Template Name (e.g. 4K Studio Remux)"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    required
                  />
                  <select
                    className="select-input"
                    value={newTemplateMode}
                    onChange={(e) => setNewTemplateMode(e.target.value as any)}
                  >
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                    <option value="thumbnail">Thumbnail</option>
                  </select>
                </div>

                <input
                  type="text"
                  className="text-input"
                  placeholder="Short description (optional)"
                  value={newTemplateDesc}
                  onChange={(e) => setNewTemplateDesc(e.target.value)}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn-secondary" style={{ fontSize: '0.78rem' }}>
                    <Plus size={14} />
                    <span>Save Preset</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={handleSave}>
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
};
