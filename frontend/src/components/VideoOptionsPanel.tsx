import React, { useEffect } from 'react';
import {
  MediaMetadata,
  VideoDownloadOptions,
  QualityPreset,
  CodecPreference,
} from '../types';
import { estimateVideoSize } from '../utils/formatHelpers';
import { HardDrive, Sliders } from 'lucide-react';

interface VideoOptionsPanelProps {
  metadata: MediaMetadata;
  options: VideoDownloadOptions;
  onChange: (options: VideoDownloadOptions) => void;
}

export const VideoOptionsPanel: React.FC<VideoOptionsPanelProps> = ({
  metadata,
  options,
  onChange,
}) => {
  const updateOption = <K extends keyof VideoDownloadOptions>(
    key: K,
    val: VideoDownloadOptions[K]
  ) => {
    onChange({ ...options, [key]: val });
  };

  const availableRes = metadata.available_resolutions || [];
  const resFpsMap = metadata.resolution_fps_map || {};

  // Determine current active resolution string
  const currentRes =
    options.quality_preset === 'best' || options.quality_preset === 'highest'
      ? availableRes[0] || '1080p'
      : options.quality_preset;

  // FPS choices strictly for current resolution
  const rawFpsList: number[] = resFpsMap[currentRes] || (resFpsMap[availableRes[0]] || [30]);
  const maxFpsForRes = Math.max(...rawFpsList, 30);

  // Standard frame rate options up to maxFpsForRes (matching VOIDDL's engine capabilities)
  const standardFpsList = [60, 50, 30, 25, 24];
  const combinedFpsSet = new Set<number>();
  rawFpsList.forEach((f) => {
    if (f > 0) combinedFpsSet.add(f);
  });
  standardFpsList.forEach((f) => {
    if (f <= maxFpsForRes) combinedFpsSet.add(f);
  });
  const availableFpsForRes = Array.from(combinedFpsSet).sort((a, b) => b - a);

  // Ensure options.quality_preset is valid for this media
  useEffect(() => {
    if (availableRes.length > 0) {
      if (
        options.quality_preset !== 'best' &&
        options.quality_preset !== 'highest' &&
        !availableRes.includes(options.quality_preset)
      ) {
        // Default to best available resolution
        onChange({
          ...options,
          quality_preset: availableRes[0] as QualityPreset,
        });
      }
    }
  }, [availableRes]);

  // Synchronize target_fps if current target_fps is not in availableFpsForRes
  useEffect(() => {
    if (options.fps_limit_enabled) {
      if (!options.target_fps || !availableFpsForRes.includes(options.target_fps)) {
        onChange({
          ...options,
          target_fps: maxFpsForRes,
        });
      }
    }
  }, [currentRes, options.fps_limit_enabled]);

  // Live estimated size
  const currentEstimate = estimateVideoSize(
    metadata,
    options.quality_preset,
    options.codec_preference,
    options.container,
    options.fps_limit_enabled,
    options.target_fps || maxFpsForRes
  );

  const getSizeForRes = (resStr: string) => {
    return estimateVideoSize(
      metadata,
      resStr as QualityPreset,
      options.codec_preference,
      options.container,
      options.fps_limit_enabled,
      options.target_fps || maxFpsForRes
    ).formatted;
  };

  const friendlyResLabel = (res: string) => {
    const num = parseInt(res.replace('p', ''), 10);
    if (num >= 4320) return `${res} (8K)`;
    if (num >= 2160) return `${res} (4K)`;
    if (num >= 1440) return `${res} (2K)`;
    if (num >= 1080) return `${res} (FHD)`;
    if (num >= 720) return `${res} (HD)`;
    if (num >= 480) return `${res} (SD)`;
    return res;
  };

  return (
    <div className="options-panel">
      {/* Live Estimated Size Banner */}
      <div className="estimated-size-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <HardDrive size={18} style={{ color: '#ffffff', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-tertiary)' }}>
              Estimated Output Size (Calculated Pre-Download)
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
              <span style={{ color: '#ffffff' }}>{currentRes.toUpperCase()}</span>
              {' • '}
              <span style={{ color: '#ffffff' }}>
                {options.fps_limit_enabled ? `${options.target_fps || maxFpsForRes} FPS` : `Max ${maxFpsForRes} FPS`}
              </span>
              {' • '}
              <span style={{ color: '#d4d4d8' }}>{options.codec_preference.toUpperCase()}</span>
              {' • '}
              <span style={{ color: '#d4d4d8' }}>{options.container.toUpperCase()}</span>
              {' : '}
              <span style={{ color: '#ffffff', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                {currentEstimate.formatted}
              </span>
            </div>
          </div>
        </div>
        <div className="estimated-size-desc">
          Real-time estimate from genuine source bitrates.
        </div>
      </div>

      <div className="settings-grid">
        {/* Dynamic Resolution Dropdown */}
        <div className="field-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="field-label">
              Resolution<span className="desktop-text-addon"> (Verified)</span>
            </label>
            <span className="pill-status pill-active desktop-text-addon" style={{ fontSize: '0.65rem' }}>
              {availableRes.length} Verified
            </span>
          </div>
          <select
            className="select-input"
            value={options.quality_preset}
            onChange={(e) => updateOption('quality_preset', e.target.value as QualityPreset)}
          >
            <option value="best">
              Best ({availableRes[0] || 'Source'}){(() => { const s = getSizeForRes(availableRes[0] || '1080p'); return s && s !== 'Est. unavailable' ? ` • ${s}` : ''; })()}
            </option>
            {availableRes.map((res) => {
              const s = getSizeForRes(res);
              return (
                <option key={res} value={res}>
                  {friendlyResLabel(res)}{s && s !== 'Est. unavailable' ? ` • ${s}` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Dynamic FPS Setting & Toggle */}
        <div className="field-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
            <label className="field-label" style={{ marginBottom: 0 }}>FPS Limit</label>
            <button
              type="button"
              onClick={() => {
                const nextEnabled = !options.fps_limit_enabled;
                onChange({
                  ...options,
                  fps_limit_enabled: nextEnabled,
                  target_fps: nextEnabled ? maxFpsForRes : undefined,
                });
              }}
              style={{
                background: options.fps_limit_enabled ? '#ffffff' : '#18181b',
                color: options.fps_limit_enabled ? '#000000' : '#a1a1aa',
                border: '1px solid #3f3f46',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {options.fps_limit_enabled ? '[ ON ]' : '[ OFF ]'}
            </button>
          </div>

          {options.fps_limit_enabled ? (
            <select
              className="select-input"
              value={options.target_fps || maxFpsForRes}
              onChange={(e) => updateOption('target_fps', parseInt(e.target.value, 10))}
            >
              {availableFpsForRes.map((fps) => (
                <option key={fps} value={fps}>
                  {fps} FPS {fps === maxFpsForRes ? '(Source Max)' : ''}
                </option>
              ))}
            </select>
          ) : (
            <div className="select-input fps-auto-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#e4e4e7' }}>
              <span>Auto ({maxFpsForRes} FPS)</span>
              <span className="desktop-text-addon" style={{ fontSize: '0.7rem', color: '#71717a' }}>Max for {currentRes}</span>
            </div>
          )}
        </div>

        {/* Video Codec Selection */}
        <div className="field-group">
          <label className="field-label">Codec Preference</label>
          <select
            className="select-input"
            value={options.codec_preference}
            onChange={(e) => updateOption('codec_preference', e.target.value as CodecPreference)}
          >
            <option value="auto">Auto / Default</option>
            <option value="h264">H.264 / AVC</option>
            <option value="vp9">VP9 (High Web)</option>
            <option value="av1">AV1 (Next-Gen)</option>
            <option value="h265">H.265 / HEVC</option>
          </select>
        </div>

        {/* Container / Extension */}
        <div className="field-group">
          <label className="field-label">Container</label>
          <select
            className="select-input"
            value={options.container}
            onChange={(e) => updateOption('container', e.target.value)}
          >
            <option value="mp4">MP4 (Universal)</option>
            <option value="mkv">MKV (Matroska)</option>
            <option value="webm">WebM (Open Web)</option>
            <option value="auto">Auto (Source)</option>
          </select>
        </div>
      </div>

      {/* Compact Reorganized Switches */}
      <div className="compact-switch-group">
        {/* Embed Metadata */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('embed_metadata', !options.embed_metadata)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">Embed Media Metadata</span>
            <span className="checkbox-desc">Tags title, artist, and upload date</span>
          </div>
          <div className={`custom-switch ${options.embed_metadata ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>

        {/* Preserve Chapters */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('preserve_chapters', !options.preserve_chapters)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">Preserve Chapter Markers</span>
            <span className="checkbox-desc">Include video timeline timestamps</span>
          </div>
          <div className={`custom-switch ${options.preserve_chapters ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>

        {/* Embed Subtitles */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('embed_subtitles', !options.embed_subtitles)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">Embed Subtitles</span>
            <span className="checkbox-desc">Burn or mux subtitles into container</span>
          </div>
          <div className={`custom-switch ${options.embed_subtitles ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>

        {/* SponsorBlock */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('sponsorblock', !options.sponsorblock)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">SponsorBlock Segments</span>
            <span className="checkbox-desc">Filter sponsored intros/promos</span>
          </div>
          <div className={`custom-switch ${options.sponsorblock ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>
      </div>

      {/* Subtitle language dropdown if subtitles enabled */}
      {options.embed_subtitles && metadata.subtitles && Object.keys(metadata.subtitles).length > 0 && (
        <div className="field-group" style={{ marginTop: '1rem' }}>
          <label className="field-label">Subtitle Language</label>
          <select
            className="select-input"
            value={options.subtitle_lang || ''}
            onChange={(e) => updateOption('subtitle_lang', e.target.value)}
          >
            <option value="">All Available Languages</option>
            {Object.keys(metadata.subtitles).map((lang) => (
              <option key={lang} value={lang.split(' ')[0]}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};
