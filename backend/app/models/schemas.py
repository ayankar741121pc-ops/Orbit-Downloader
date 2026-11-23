from typing import Optional, List, Dict, Any, Union
from pydantic import BaseModel, Field
from enum import Enum


class DownloadMode(str, Enum):
    VIDEO = "video"
    AUDIO = "audio"
    THUMBNAIL = "thumbnail"


class QualityPreset(str, Enum):
    BEST = "best"
    HIGHEST = "highest"
    P4320 = "4320p"
    P2160 = "2160p"
    P1440 = "1440p"
    P1080 = "1080p"
    P720 = "720p"
    P480 = "480p"
    P360 = "360p"
    LOWEST = "lowest"
    NORMAL = "normal"
    HIGH = "high"


class CodecPreference(str, Enum):
    AUTO = "auto"
    H264 = "h264"
    H265 = "h265"
    VP9 = "vp9"
    AV1 = "av1"


class AudioFormat(str, Enum):
    AUTO = "auto"
    OPUS = "opus"
    M4A = "m4a"
    MP3 = "mp3"
    WAV = "wav"


class AudioQuality(str, Enum):
    BEST = "best"
    Q320 = "320"
    Q256 = "256"
    Q192 = "192"
    Q128 = "128"
    Q96 = "96"
    Q64 = "64"
    Q32 = "32"


class JobStatus(str, Enum):
    QUEUED = "queued"
    ANALYZING = "analyzing"
    DOWNLOADING = "downloading"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


# Request Models
class ExtractRequest(BaseModel):
    url: str
    playlist_items: Optional[str] = None


class VideoDownloadOptions(BaseModel):
    format_mode: str = "suggested"  # auto, suggested, custom
    format_id: Optional[str] = None
    quality_preset: Union[QualityPreset, str] = QualityPreset.NORMAL
    codec_preference: CodecPreference = CodecPreference.AUTO
    fps_limit_enabled: bool = False
    target_fps: Optional[int] = None
    container: str = "mp4"  # auto, mp4, mkv, webm
    embed_subtitles: bool = False
    subtitle_lang: Optional[str] = None
    download_subtitles_separately: bool = False
    embed_metadata: bool = True
    remux_to_mkv: bool = False
    preserve_chapters: bool = True
    sponsorblock: bool = False
    transcode: bool = False  # Explicit FFmpeg re-encoding if needed
    estimated_size: Optional[int] = None
    estimated_size_str: Optional[str] = None


class AudioDownloadOptions(BaseModel):
    format: AudioFormat = AudioFormat.AUTO
    quality: AudioQuality = AudioQuality.BEST
    convert_to: Optional[str] = "mp3"  # no_conversion, mp3, m4a, wav
    embed_thumbnail: bool = True
    embed_metadata: bool = True
    subtitle_lang: Optional[str] = None
    estimated_size: Optional[int] = None
    estimated_size_str: Optional[str] = None


class ThumbnailDownloadOptions(BaseModel):
    quality: str = "best"  # best, original
    format: str = "original"  # original, jpg, png, webp


class DownloadRequest(BaseModel):
    url: str
    mode: DownloadMode = DownloadMode.VIDEO
    video_options: Optional[VideoDownloadOptions] = Field(default_factory=VideoDownloadOptions)
    audio_options: Optional[AudioDownloadOptions] = Field(default_factory=AudioDownloadOptions)
    thumbnail_options: Optional[ThumbnailDownloadOptions] = Field(default_factory=ThumbnailDownloadOptions)
    custom_filename: Optional[str] = None
    concurrent_fragments: int = 4
    speed_limit: Optional[int] = None
    retries: int = 5
    playlist_indices: Optional[List[int]] = None
    template_id: Optional[str] = None
    source_url: Optional[str] = None
    selected_resolution: Optional[str] = None
    selected_fps: Optional[int] = None
    selected_codec: Optional[str] = None
    output_format: Optional[str] = None
    estimated_size: Optional[int] = None
    estimated_size_str: Optional[str] = None
    engine_preference: Optional[str] = "auto"


# Response & Data Models
class FormatDetail(BaseModel):
    format_id: str
    ext: str
    resolution: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    vcodec: Optional[str] = None
    acodec: Optional[str] = None
    filesize: Optional[int] = None
    filesize_approx: Optional[int] = None
    tbr: Optional[float] = None
    vbr: Optional[float] = None
    abr: Optional[float] = None
    format_note: Optional[str] = None
    is_video_only: bool = False
    is_audio_only: bool = False
    is_combo: bool = False
    readable_codec: Optional[str] = None


class ThumbnailDetail(BaseModel):
    id: Optional[str] = None
    url: str
    width: Optional[int] = None
    height: Optional[int] = None
    resolution: Optional[str] = None
    preference: Optional[int] = None


class PlaylistItem(BaseModel):
    id: str
    title: str
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    url: str


class MediaMetadata(BaseModel):
    id: str
    title: str
    uploader: Optional[str] = None
    duration: Optional[float] = None
    duration_string: Optional[str] = None
    thumbnail: Optional[str] = None
    description: Optional[str] = None
    view_count: Optional[int] = None
    webpage_url: str
    extractor: Optional[str] = None
    is_playlist: bool = False
    playlist_count: Optional[int] = None
    playlist_items: Optional[List[PlaylistItem]] = None
    available_resolutions: List[str] = []
    available_codecs: List[str] = []
    available_containers: List[str] = []
    available_audio_codecs: List[str] = []
    resolution_fps_map: Dict[str, List[int]] = Field(default_factory=dict)
    resolution_codecs_map: Dict[str, List[str]] = Field(default_factory=dict)
    voiddl_available: bool = False
    video_formats: List[FormatDetail] = []
    audio_formats: List[FormatDetail] = []
    thumbnails: List[ThumbnailDetail] = []
    subtitles: Dict[str, Any] = {}
    chapters: Optional[List[Dict[str, Any]]] = None


class JobInfo(BaseModel):
    job_id: str
    url: str
    source_url: Optional[str] = None
    mode: DownloadMode
    status: JobStatus
    progress: float = 0.0
    speed: Optional[str] = None
    speed_raw: Optional[float] = None
    eta: Optional[str] = None
    eta_raw: Optional[Union[int, float]] = None
    total_bytes: Optional[Union[int, float]] = None
    downloaded_bytes: Optional[Union[int, float]] = None
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    filename: Optional[str] = None
    file_size: Optional[Union[int, float]] = None
    file_available: bool = False
    error: Optional[str] = None
    selected_resolution: Optional[str] = None
    selected_fps: Optional[int] = None
    selected_codec: Optional[str] = None
    output_format: Optional[str] = None
    estimated_size: Optional[int] = None
    estimated_size_str: Optional[str] = None
    final_resolution: Optional[str] = None
    final_fps: Optional[int] = None
    final_codec: Optional[str] = None
    final_container: Optional[str] = None
    engine_used: Optional[str] = None
    created_at: str
    completed_at: Optional[str] = None


class CustomTemplate(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    mode: DownloadMode = DownloadMode.VIDEO
    options: Dict[str, Any] = {}
    created_at: str
