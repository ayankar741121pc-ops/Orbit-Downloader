export type DownloadMode = 'video' | 'audio' | 'thumbnail';

export type QualityPreset = 
  | 'best'
  | 'highest'
  | '4320p'
  | '2160p'
  | '1440p'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | 'lowest'
  | 'normal'
  | 'high';

export type CodecPreference = 'auto' | 'h264' | 'h265' | 'vp9' | 'av1';

export type AudioFormat = 'auto' | 'opus' | 'm4a' | 'mp3' | 'wav';

export type AudioQuality = 'best' | '320' | '256' | '192' | '128' | '96' | '64' | '32';

export type JobStatus = 
  | 'queued'
  | 'analyzing'
  | 'downloading'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface FormatDetail {
  format_id: string;
  ext: string;
  resolution?: string;
  width?: number;
  height?: number;
  fps?: number;
  vcodec?: string;
  acodec?: string;
  filesize?: number;
  filesize_approx?: number;
  tbr?: number;
  vbr?: number;
  abr?: number;
  format_note?: string;
  is_video_only: boolean;
  is_audio_only: boolean;
  is_combo: boolean;
  readable_codec?: string;
}

export interface ThumbnailDetail {
  id?: string;
  url: string;
  width?: number;
  height?: number;
  resolution?: string;
  preference?: number;
}

export interface PlaylistItem {
  id: string;
  title: string;
  duration?: number;
  thumbnail?: string;
  url: string;
}

export interface MediaMetadata {
  id: string;
  title: string;
  uploader?: string;
  duration?: number;
  duration_string?: string;
  thumbnail?: string;
  description?: string;
  view_count?: number;
  webpage_url: string;
  extractor?: string;
  is_playlist: boolean;
  playlist_count?: number;
  playlist_items?: PlaylistItem[];
  available_resolutions: string[];
  available_codecs: string[];
  available_containers: string[];
  available_audio_codecs: string[];
  resolution_fps_map?: Record<string, number[]>;
  resolution_codecs_map?: Record<string, string[]>;
  voiddl_available?: boolean;
  video_formats: FormatDetail[];
  audio_formats: FormatDetail[];
  thumbnails: ThumbnailDetail[];
  subtitles: Record<string, { ext?: string; name?: string }[]>;
  chapters?: { start_time: number; end_time: number; title: string }[];
}

export interface VideoDownloadOptions {
  format_mode: 'auto' | 'suggested' | 'custom';
  format_id?: string;
  quality_preset: QualityPreset;
  codec_preference: CodecPreference;
  fps_limit_enabled?: boolean;
  target_fps?: number;
  container: string;
  embed_subtitles: boolean;
  subtitle_lang?: string;
  download_subtitles_separately: boolean;
  embed_metadata: boolean;
  remux_to_mkv: boolean;
  preserve_chapters: boolean;
  sponsorblock: boolean;
  transcode: boolean;
  estimated_size?: number;
  estimated_size_str?: string;
}

export interface AudioDownloadOptions {
  format: AudioFormat;
  quality: AudioQuality;
  convert_to?: string;
  embed_thumbnail: boolean;
  embed_metadata: boolean;
  subtitle_lang?: string;
  estimated_size?: number;
  estimated_size_str?: string;
}

export interface ThumbnailDownloadOptions {
  quality: string;
  format: string;
}

export interface DownloadRequest {
  url: string;
  mode: DownloadMode;
  video_options?: VideoDownloadOptions;
  audio_options?: AudioDownloadOptions;
  thumbnail_options?: ThumbnailDownloadOptions;
  custom_filename?: string;
  concurrent_fragments?: number;
  speed_limit?: number;
  retries?: number;
  playlist_indices?: number[];
  template_id?: string;
  source_url?: string;
  selected_resolution?: string;
  selected_fps?: number;
  selected_codec?: string;
  output_format?: string;
  estimated_size?: number;
  estimated_size_str?: string;
  engine_preference?: 'auto' | 'voiddl' | 'native';
}

export interface JobInfo {
  job_id: string;
  url: string;
  source_url?: string;
  mode: DownloadMode;
  status: JobStatus;
  progress: number;
  speed?: string;
  speed_raw?: number;
  eta?: string;
  eta_raw?: number;
  total_bytes?: number;
  downloaded_bytes?: number;
  title?: string;
  thumbnail?: string;
  filename?: string;
  file_size?: number;
  file_available: boolean;
  error?: string;
  selected_resolution?: string;
  selected_fps?: number;
  selected_codec?: string;
  output_format?: string;
  estimated_size?: number;
  estimated_size_str?: string;
  final_resolution?: string;
  final_fps?: number;
  final_codec?: string;
  final_container?: string;
  engine_used?: string;
  created_at: string;
  completed_at?: string;
}

export interface CustomTemplate {
  id: string;
  name: string;
  description?: string;
  mode: DownloadMode;
  options: Record<string, any>;
  created_at: string;
}

export interface AppSettings {
  defaultMode: DownloadMode;
  defaultVideoQuality: QualityPreset;
  defaultVideoContainer: string;
  defaultAudioFormat: string;
  defaultAudioQuality: AudioQuality;
  concurrentFragments: number;
  maxConcurrentDownloads: number;
  embedMetadata: boolean;
  embedArtwork: boolean;
  twinkleEffect: boolean;
}
