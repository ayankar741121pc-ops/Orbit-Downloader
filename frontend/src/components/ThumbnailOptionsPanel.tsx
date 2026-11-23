import React from 'react';
import { MediaMetadata, ThumbnailDownloadOptions } from '../types';
import { Image as ImageIcon, ExternalLink } from 'lucide-react';

interface ThumbnailOptionsPanelProps {
  metadata: MediaMetadata;
  options: ThumbnailDownloadOptions;
  onChange: (options: ThumbnailDownloadOptions) => void;
  onDirectDownload: () => void;
  isDownloading: boolean;
}

export const ThumbnailOptionsPanel: React.FC<ThumbnailOptionsPanelProps> = ({
  metadata,
  options,
  onChange,
  onDirectDownload,
  isDownloading,
}) => {
  const updateOption = <K extends keyof ThumbnailDownloadOptions>(
    key: K,
    val: ThumbnailDownloadOptions[K]
  ) => {
    onChange({ ...options, [key]: val });
  };

  // Find highest resolution thumbnail if available
  const topThumb = metadata.thumbnails && metadata.thumbnails.length > 0
    ? metadata.thumbnails.reduce((prev, curr) =>
        (curr.width || 0) > (prev.width || 0) ? curr : prev,
        metadata.thumbnails[0]
      )
    : null;

  const currentThumbUrl = topThumb?.url || metadata.thumbnail || '';
  const resolutionDisplay = topThumb?.width && topThumb?.height
    ? `${topThumb.width} × ${topThumb.height}`
    : topThumb?.resolution || 'Original Resolution';

  return (
    <div className="options-panel">
      {/* Thumbnail High-Res Display Card */}
      <div
        style={{
          display: 'flex',
          gap: '1.25rem',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
          padding: '1rem',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            maxWidth: '320px',
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: 'var(--radius-xs)',
            overflow: 'hidden',
            backgroundColor: '#000000',
            border: '1px solid var(--border-mid)',
            position: 'relative',
          }}
        >
          {currentThumbUrl ? (
            <img
              src={currentThumbUrl}
              alt="Thumbnail preview"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#666' }}>
              <ImageIcon size={32} />
            </div>
          )}
        </div>

        <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="pill-status pill-active">
              {resolutionDisplay}
            </span>
            <span className="pill-status pill-muted">
              {options.format.toUpperCase()} Target
            </span>
          </div>

          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Direct image extraction extracts pure visual artwork from CDN streams without downloading or parsing video streams.
          </p>

          {currentThumbUrl && (
            <a
              href={currentThumbUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-primary)',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <ExternalLink size={13} /> Open full original in new tab
            </a>
          )}
        </div>
      </div>

      <div className="settings-grid">
        {/* Quality Preference */}
        <div className="field-group">
          <label className="field-label">Image Quality</label>
          <select
            className="select-input"
            value={options.quality}
            onChange={(e) => updateOption('quality', e.target.value)}
          >
            <option value="best">Highest Available Quality (Max Resolution)</option>
            <option value="original">Original Untouched Image</option>
          </select>
        </div>

        {/* Format Selection */}
        <div className="field-group">
          <label className="field-label">Export Format</label>
          <select
            className="select-input"
            value={options.format}
            onChange={(e) => updateOption('format', e.target.value)}
          >
            <option value="original">Original Format (Source Provided)</option>
            <option value="jpg">JPG / JPEG (Standard)</option>
            <option value="png">PNG (Lossless / Transparency)</option>
            <option value="webp">WebP (Optimized Next-Gen)</option>
          </select>
        </div>
      </div>
    </div>
  );
};
