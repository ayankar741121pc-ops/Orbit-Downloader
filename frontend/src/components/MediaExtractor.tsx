import React, { useState } from 'react';
import {
  DownloadMode,
  MediaMetadata,
  VideoDownloadOptions,
  AudioDownloadOptions,
  ThumbnailDownloadOptions,
  DownloadRequest,
} from '../types';
import { extractMedia } from '../services/api';
import { estimateVideoSize, estimateAudioSize } from '../utils/formatHelpers';
import { VideoOptionsPanel } from './VideoOptionsPanel';
import { AudioOptionsPanel } from './AudioOptionsPanel';
import { ThumbnailOptionsPanel } from './ThumbnailOptionsPanel';
import {
  Search,
  Clipboard,
  X,
  Video,
  Music,
  Image as ImageIcon,
  ArrowRight,
  ListVideo,
  AlertTriangle,
} from 'lucide-react';

interface MediaExtractorProps {
  onQueueDownload: (request: DownloadRequest) => void;
  isQueueing: boolean;
  initialUrl?: string | null;
  onClearInitialUrl?: () => void;
}

export const MediaExtractor: React.FC<MediaExtractorProps> = ({
  onQueueDownload,
  isQueueing,
  initialUrl,
  onClearInitialUrl,
}) => {
  const [url, setUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<MediaMetadata | null>(null);

  // Selected Mode: VIDEO, AUDIO, THUMBNAIL
  const [activeMode, setActiveMode] = useState<DownloadMode>('video');

  // Mode Options
  const [videoOptions, setVideoOptions] = useState<VideoDownloadOptions>({
    format_mode: 'suggested',
    quality_preset: 'normal',
    codec_preference: 'auto',
    container: 'mp4',
    embed_subtitles: false,
    download_subtitles_separately: false,
    embed_metadata: true,
    remux_to_mkv: false,
    preserve_chapters: true,
    sponsorblock: false,
    transcode: false,
  });

  const [audioOptions, setAudioOptions] = useState<AudioDownloadOptions>({
    format: 'auto',
    quality: 'best',
    convert_to: 'mp3',
    embed_thumbnail: true,
    embed_metadata: true,
  });

  const [thumbnailOptions, setThumbnailOptions] = useState<ThumbnailDownloadOptions>({
    quality: 'best',
    format: 'original',
  });

  // Common parameters
  const [customFilename, setCustomFilename] = useState('');
  const [selectedPlaylistIndices, setSelectedPlaylistIndices] = useState<number[]>([]);
  const [showPlaylistSelector, setShowPlaylistSelector] = useState(false);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
      }
    } catch {
      // Clipboard permission denied or unsupported
    }
  };

  const handleClear = () => {
    setUrl('');
    setMetadata(null);
    setError(null);
  };

  const runAnalyze = async (targetUrl: string) => {
    if (!targetUrl.trim()) return;

    setIsAnalyzing(true);
    setError(null);
    try {
      const data = await extractMedia(targetUrl.trim());
      setMetadata(data);
      if (data.video_formats.length === 0 && data.audio_formats.length === 0 && data.thumbnails && data.thumbnails.length > 0) {
        setActiveMode('thumbnail');
      } else if (data.available_resolutions && data.available_resolutions.length > 0) {
        setActiveMode('video');
        const topRes = data.available_resolutions[0];
        const resFps = (data.resolution_fps_map && data.resolution_fps_map[topRes]) || [30];
        setVideoOptions((prev) => ({
          ...prev,
          quality_preset: topRes as any,
          target_fps: resFps[0] || 30,
        }));
      }
      // If it's a playlist, preselect all indices by default
      if (data.is_playlist && data.playlist_items) {
        setSelectedPlaylistIndices(data.playlist_items.map((_, i) => i + 1));
      }
    } catch (err: any) {
      setError(err.message || 'Unable to inspect media. Check URL and try again.');
      setMetadata(null);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAnalyze = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await runAnalyze(url);
  };

  // Automatically trigger analyze if initialUrl is passed (e.g. from history redownload)
  React.useEffect(() => {
    if (initialUrl && initialUrl.trim()) {
      const clean = initialUrl.trim();
      setUrl(clean);
      runAnalyze(clean);
      if (onClearInitialUrl) onClearInitialUrl();
    }
  }, [initialUrl]);

  // Size estimations for active metadata
  const currentVideoEstimate = metadata
    ? estimateVideoSize(
        metadata,
        videoOptions.quality_preset,
        videoOptions.codec_preference,
        videoOptions.container,
        videoOptions.fps_limit_enabled,
        videoOptions.target_fps
      )
    : null;
  const currentAudioEstimate = metadata
    ? estimateAudioSize(metadata, audioOptions.quality, audioOptions.convert_to || 'mp3')
    : null;

  const handleDownload = () => {
    if (!url.trim()) return;

    const sourceUrl = metadata?.webpage_url || url.trim();
    let selectedRes: string | undefined;
    let selectedFps: number | undefined;
    let selectedCodec: string | undefined;
    let outputFormat: string | undefined;
    let estimatedSize: number | undefined;
    let estimatedSizeStr: string | undefined;

    if (activeMode === 'video') {
      selectedRes = videoOptions.quality_preset;
      selectedFps = videoOptions.target_fps;
      selectedCodec = videoOptions.codec_preference;
      outputFormat = videoOptions.container;
      if (currentVideoEstimate) {
        estimatedSize = currentVideoEstimate.bytes;
        estimatedSizeStr = currentVideoEstimate.formatted;
      }
    } else if (activeMode === 'audio') {
      selectedRes = `${audioOptions.quality}k`;
      selectedCodec = audioOptions.convert_to || 'mp3';
      outputFormat = audioOptions.convert_to || 'mp3';
      if (currentAudioEstimate) {
        estimatedSize = currentAudioEstimate.bytes;
        estimatedSizeStr = currentAudioEstimate.formatted;
      }
    } else if (activeMode === 'thumbnail') {
      selectedRes = thumbnailOptions.quality;
      outputFormat = thumbnailOptions.format;
    }

    const req: DownloadRequest = {
      url: url.trim(),
      source_url: sourceUrl,
      mode: activeMode,
      selected_resolution: selectedRes,
      selected_fps: selectedFps,
      selected_codec: selectedCodec,
      output_format: outputFormat,
      estimated_size: estimatedSize,
      estimated_size_str: estimatedSizeStr,
      custom_filename: customFilename.trim() || undefined,
      video_options: activeMode === 'video' ? {
        ...videoOptions,
        estimated_size: estimatedSize,
        estimated_size_str: estimatedSizeStr,
      } : undefined,
      audio_options: activeMode === 'audio' ? {
        ...audioOptions,
        estimated_size: estimatedSize,
        estimated_size_str: estimatedSizeStr,
      } : undefined,
      thumbnail_options: activeMode === 'thumbnail' ? thumbnailOptions : undefined,
      playlist_indices: metadata?.is_playlist && selectedPlaylistIndices.length > 0 ? selectedPlaylistIndices : undefined,
    };

    onQueueDownload(req);
  };

  const togglePlaylistItem = (idx: number) => {
    if (selectedPlaylistIndices.includes(idx)) {
      setSelectedPlaylistIndices(selectedPlaylistIndices.filter((i) => i !== idx));
    } else {
      setSelectedPlaylistIndices([...selectedPlaylistIndices, idx]);
    }
  };

  return (
    <div className={`media-extractor-wrapper ${metadata ? 'has-active-media' : ''}`}>
      {/* Hero Header */}
      <div className="hero-section">
        <h1 className="hero-title">Download anything.</h1>
        <p className="hero-subtitle">
          Minimalist, high-performance media downloader powered by DUSKSTREAM.
        </p>
      </div>

      {/* Input Card */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-inner">
          <form onSubmit={handleAnalyze}>
            <div className="input-group">
              <input
                type="text"
                className="url-input"
                placeholder="Paste URL (YouTube, Instagram, TikTok, X, Reddit, SoundCloud...)..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={isAnalyzing}
                autoFocus
              />

              {url && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleClear}
                  title="Clear URL"
                >
                  <X size={16} />
                </button>
              )}

              <button
                type="button"
                className="icon-btn"
                onClick={handlePaste}
                title="Paste from clipboard"
              >
                <Clipboard size={16} />
              </button>

              <button
                type="submit"
                className="btn-primary"
                disabled={isAnalyzing || !url.trim()}
              >
                {isAnalyzing ? (
                  <>
                    <div className="spinner spinner-dark" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Search size={15} />
                    <span>Analyze</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Error Message */}
          {error && (
            <div
              className="notice-box"
              style={{
                marginTop: '1rem',
                border: '1px solid #4a2222',
                backgroundColor: '#170c0c',
                color: '#ff9999',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
              }}
            >
              <AlertTriangle size={16} color="#ff6666" style={{ flexShrink: 0 }} />
              <div>
                <strong>Extraction Error: </strong>
                <span>{error}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Media Configuration Card (Once Analyzed) */}
      {metadata && (
        <div className="card">
          <div className="card-inner">
            {/* Header info */}
            <div className="media-preview-box">
              <div className="media-thumbnail-wrap">
                {metadata.thumbnail ? (
                  <img
                    src={metadata.thumbnail}
                    alt={metadata.title}
                    className="media-thumbnail-img"
                  />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#666' }}>
                    <Video size={28} />
                  </div>
                )}
                {metadata.duration_string && (
                  <span className="duration-chip">{metadata.duration_string}</span>
                )}
              </div>

              <div className="media-details">
                <h2 className="media-title">{metadata.title}</h2>
                <div className="media-meta-line">
                  {metadata.uploader && <span>{metadata.uploader}</span>}
                  {metadata.extractor && <span className="meta-chip">{metadata.extractor.toUpperCase()}</span>}
                  {metadata.is_playlist && (
                    <span className="meta-chip" style={{ color: '#ffffff', borderColor: '#ffffff' }}>
                      Playlist ({metadata.playlist_count || metadata.playlist_items?.length || 0} items)
                    </span>
                  )}
                  {metadata.view_count && (
                    <span>{metadata.view_count.toLocaleString()} views</span>
                  )}
                </div>
              </div>
            </div>

            {/* Playlist Item Selector (if playlist) */}
            {metadata.is_playlist && metadata.playlist_items && metadata.playlist_items.length > 0 && (
              <div style={{ marginTop: '1.25rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowPlaylistSelector(!showPlaylistSelector)}
                    style={{ fontSize: '0.78rem', minHeight: '32px' }}
                  >
                    <ListVideo size={14} />
                    <span>
                      {showPlaylistSelector ? 'Hide' : 'Select'} Playlist Videos ({selectedPlaylistIndices.length}/{metadata.playlist_items.length} selected)
                    </span>
                  </button>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="nav-btn"
                      onClick={() => setSelectedPlaylistIndices(metadata.playlist_items!.map((_, i) => i + 1))}
                      style={{ fontSize: '0.72rem', minHeight: '28px', padding: '0 8px' }}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="nav-btn"
                      onClick={() => setSelectedPlaylistIndices([])}
                      style={{ fontSize: '0.72rem', minHeight: '28px', padding: '0 8px' }}
                    >
                      Deselect
                    </button>
                  </div>
                </div>

                {showPlaylistSelector && (
                  <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem', backgroundColor: 'var(--bg-input)', padding: '0.5rem', borderRadius: 'var(--radius-sm)' }}>
                    {metadata.playlist_items.map((item, idx) => {
                      const itemIdx = idx + 1;
                      const isSelected = selectedPlaylistIndices.includes(itemIdx);
                      return (
                        <div
                          key={item.id}
                          onClick={() => togglePlaylistItem(itemIdx)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.65rem',
                            padding: '0.35rem 0.5rem',
                            borderRadius: 'var(--radius-xs)',
                            cursor: 'pointer',
                            backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                            fontSize: '0.8rem',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            style={{ accentColor: '#ffffff' }}
                          />
                          <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-tertiary)', width: '22px' }}>
                            {itemIdx}
                          </span>
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* THREE DISTINCT DOWNLOAD MODES */}
            <div className="mode-segmented-tabs">
              <button
                type="button"
                className={`mode-tab-btn ${activeMode === 'video' ? 'active' : ''}`}
                onClick={() => setActiveMode('video')}
              >
                <Video size={15} />
                <span>Video</span>
              </button>

              <button
                type="button"
                className={`mode-tab-btn ${activeMode === 'audio' ? 'active' : ''}`}
                onClick={() => setActiveMode('audio')}
              >
                <Music size={15} />
                <span>Audio</span>
              </button>

              <button
                type="button"
                className={`mode-tab-btn ${activeMode === 'thumbnail' ? 'active' : ''}`}
                onClick={() => setActiveMode('thumbnail')}
              >
                <ImageIcon size={15} />
                <span>Thumbnail</span>
              </button>
            </div>

            {/* Mode-Specific Options Panel */}
            {activeMode === 'video' && (
              <VideoOptionsPanel
                metadata={metadata}
                options={videoOptions}
                onChange={setVideoOptions}
              />
            )}

            {activeMode === 'audio' && (
              <AudioOptionsPanel
                metadata={metadata}
                options={audioOptions}
                onChange={setAudioOptions}
              />
            )}

            {activeMode === 'thumbnail' && (
              <ThumbnailOptionsPanel
                metadata={metadata}
                options={thumbnailOptions}
                onChange={setThumbnailOptions}
                onDirectDownload={handleDownload}
                isDownloading={isQueueing}
              />
            )}

            {/* Custom Filename Field (Scroll area) */}
            <div className="custom-filename-field" style={{ marginTop: '0.85rem' }}>
              <label className="field-label" style={{ marginBottom: '0.35rem', display: 'block' }}>Output Filename (Optional)</label>
              <input
                type="text"
                className="text-input"
                style={{ width: '100%', fontSize: '0.84rem' }}
                placeholder="Leave blank for original source title..."
                value={customFilename}
                onChange={(e) => setCustomFilename(e.target.value)}
              />
            </div>

            {/* Action Bar (Sticky above bottom nav on mobile, standard inline on desktop) */}
            <div className="action-bar">
              <div className="action-bar-summary">
                <span className="action-bar-target-label" style={{ color: 'var(--text-tertiary)' }}>Target:</span>
                <span className="action-bar-target-val" style={{ color: '#ffffff', fontWeight: 600 }}>
                  {activeMode === 'video' && `${videoOptions.quality_preset.toUpperCase()} • ${videoOptions.container.toUpperCase()}`}
                  {activeMode === 'audio' && `${(audioOptions.convert_to || 'mp3').toUpperCase()} • ${audioOptions.quality}k`}
                  {activeMode === 'thumbnail' && `${thumbnailOptions.format.toUpperCase()}`}
                </span>
                {(activeMode === 'video' && currentVideoEstimate) && (
                  <span className="meta-chip action-bar-est-chip" style={{ color: '#ffffff', borderColor: '#52525b' }}>
                    {currentVideoEstimate.formatted}
                  </span>
                )}
                {(activeMode === 'audio' && currentAudioEstimate) && (
                  <span className="meta-chip action-bar-est-chip" style={{ color: '#ffffff', borderColor: '#52525b' }}>
                    {currentAudioEstimate.formatted}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="btn-primary action-bar-download-btn"
                onClick={handleDownload}
                disabled={isQueueing}
              >
                {isQueueing ? (
                  <>
                    <div className="spinner spinner-dark" />
                    <span>Queuing...</span>
                  </>
                ) : (
                  <>
                    <span>Download {activeMode.toUpperCase()}</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
