import React from 'react';
import {
  MediaMetadata,
  AudioDownloadOptions,
  AudioFormat,
  AudioQuality,
} from '../types';
import { estimateAudioSize } from '../utils/formatHelpers';
import { Info, HardDrive } from 'lucide-react';

interface AudioOptionsPanelProps {
  metadata: MediaMetadata;
  options: AudioDownloadOptions;
  onChange: (options: AudioDownloadOptions) => void;
}

export const AudioOptionsPanel: React.FC<AudioOptionsPanelProps> = ({
  metadata,
  options,
  onChange,
}) => {
  const updateOption = <K extends keyof AudioDownloadOptions>(
    key: K,
    val: AudioDownloadOptions[K]
  ) => {
    onChange({ ...options, [key]: val });
  };

  const currentEstimate = estimateAudioSize(
    metadata,
    options.quality,
    options.convert_to || 'mp3'
  );

  const getSizeForQuality = (q: AudioQuality) => {
    return estimateAudioSize(metadata, q, options.convert_to || 'mp3').formatted;
  };

  return (
    <div className="options-panel">
      {/* Live Estimated Size Banner */}
      <div className="estimated-size-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <HardDrive size={18} style={{ color: '#ffffff', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-tertiary)' }}>
              Estimated Audio Size (Before Download)
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
              <span style={{ color: '#ffffff' }}>{(options.convert_to || 'mp3').toUpperCase()}</span>
              {' • '}
              <span style={{ color: '#d4d4d8' }}>{options.quality.toUpperCase()} Kbps</span>
              {' : '}
              <span style={{ color: '#ffffff', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                {currentEstimate.formatted}
              </span>
            </div>
          </div>
        </div>
        <div className="estimated-size-desc">
          Calculated from duration and encoding bitrate.
        </div>
      </div>

      <div className="settings-grid">
        {/* Audio Format / Conversion */}
        <div className="field-group">
          <label className="field-label">Format<span className="desktop-text-addon"> & Conversion</span></label>
          <select
            className="select-input"
            value={options.convert_to || 'mp3'}
            onChange={(e) => updateOption('convert_to', e.target.value)}
          >
            <option value="mp3">MP3 (Universal)</option>
            <option value="m4a">M4A / AAC</option>
            <option value="opus">OPUS (Modern)</option>
            <option value="wav">WAV (Lossless)</option>
            <option value="no_conversion">No Conversion</option>
          </select>
        </div>

        {/* Audio Quality / Bitrate */}
        <div className="field-group">
          <label className="field-label">Bitrate<span className="desktop-text-addon"> / Quality</span></label>
          <select
            className="select-input"
            value={options.quality}
            onChange={(e) => updateOption('quality', e.target.value as AudioQuality)}
            disabled={options.convert_to === 'no_conversion'}
          >
            <option value="best">Best • {getSizeForQuality('best')}</option>
            <option value="320">320k • {getSizeForQuality('320')}</option>
            <option value="256">256k • {getSizeForQuality('256')}</option>
            <option value="192">192k • {getSizeForQuality('192')}</option>
            <option value="128">128k • {getSizeForQuality('128')}</option>
            <option value="96">96k • {getSizeForQuality('96')}</option>
            <option value="64">64k • {getSizeForQuality('64')}</option>
          </select>
        </div>
      </div>

      {/* Bitrate technical notice */}
      <div className="notice-box" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.2rem' }}>
          <Info size={14} color="#a0a0aa" />
          <strong>Acoustic Fidelity Notice:</strong>
        </div>
        <span>
          Online streaming sources typically encode audio up to ~160 Kbps OPUS/AAC. Selecting a higher target bitrate (e.g., 320k MP3) ensures conversion transparency without compression loss, but cannot artificially restore audio frequency data absent from the source recording.
        </span>
      </div>

      {/* Compact Reorganized Switches */}
      <div className="compact-switch-group">
        {/* Embed Artwork */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('embed_thumbnail', !options.embed_thumbnail)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">Embed Cover Artwork</span>
            <span className="checkbox-desc">Attach video thumbnail as ID3/MP4 album art</span>
          </div>
          <div className={`custom-switch ${options.embed_thumbnail ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>

        {/* Embed Metadata */}
        <div
          className="compact-switch-row"
          onClick={() => updateOption('embed_metadata', !options.embed_metadata)}
        >
          <div className="checkbox-label">
            <span className="checkbox-title">Embed ID3/Audio Tags</span>
            <span className="checkbox-desc">Tags artist, title, album, and date via Mutagen</span>
          </div>
          <div className={`custom-switch ${options.embed_metadata ? 'checked' : ''}`}>
            <div className="switch-knob" />
          </div>
        </div>
      </div>
    </div>
  );
};
