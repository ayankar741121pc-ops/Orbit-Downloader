import {
  MediaMetadata,
  QualityPreset,
  CodecPreference,
  AudioQuality,
} from '../types';

export const formatBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return `${val.toFixed(1)} ${units[u]}`;
};

const getFormatEffectiveHeight = (f: { width?: number; height?: number; resolution?: string }): number => {
  const w = f.width || 0;
  const h = f.height || 0;
  if (w > 0 && h > 0) return Math.min(w, h);
  if (h > 0) return h;
  if (f.resolution) {
    if (f.resolution.includes('x')) {
      const parts = f.resolution.split('x').map((p) => parseInt(p, 10)).filter((n) => !isNaN(n) && n > 0);
      if (parts.length === 2) return Math.min(parts[0], parts[1]);
    }
    const digits = parseInt(f.resolution.replace(/[^0-9]/g, ''), 10);
    if (!isNaN(digits) && digits > 0) return digits;
  }
  return 0;
};

export const getTargetHeightForPreset = (
  preset: QualityPreset | string,
  availableFormats: Array<{ height?: number; width?: number; resolution?: string }>
): number => {
  const heights = availableFormats
    .map((f) => getFormatEffectiveHeight(f))
    .filter((h) => h > 0);

  const maxHeight = heights.length > 0 ? Math.max(...heights) : 1080;
  const minHeight = heights.length > 0 ? Math.min(...heights) : 360;

  if (typeof preset === 'string') {
    const digits = preset.replace(/[^0-9]/g, '');
    if (digits.length > 0) {
      const parsed = parseInt(digits, 10);
      if (!isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }

  switch (preset) {
    case 'best':
    case 'highest':
      return maxHeight;
    case 'normal':
    case 'high':
      return Math.min(1080, maxHeight);
    case 'lowest':
      return minHeight;
    default:
      return 1080;
  }
};

const matchesCodec = (vcodec: string | undefined, pref: CodecPreference): boolean => {
  if (pref === 'auto' || !vcodec) return true;
  const vc = vcodec.toLowerCase();
  switch (pref) {
    case 'h264':
      return vc.includes('avc') || vc.includes('h264');
    case 'h265':
      return vc.includes('hevc') || vc.includes('h265') || vc.includes('hev1') || vc.includes('hvc1');
    case 'vp9':
      return vc.includes('vp9') || vc.includes('vp09');
    case 'av1':
      return vc.includes('av01') || vc.includes('av1');
    default:
      return true;
  }
};

export const estimateVideoSize = (
  metadata: MediaMetadata,
  preset: QualityPreset,
  codec: CodecPreference,
  container: string,
  fpsLimitEnabled?: boolean,
  targetFps?: number
): { bytes: number; formatted: string } => {
  const formats = metadata.video_formats || [];
  const duration = metadata.duration || 0;

  if (formats.length === 0) {
    // Default fallback based on duration & preset
    const targetH = getTargetHeightForPreset(preset, []);
    let bitrateKbps = 2500;
    if (targetH >= 4320) bitrateKbps = 35000;
    else if (targetH >= 2160) bitrateKbps = 18000;
    else if (targetH >= 1440) bitrateKbps = 10000;
    else if (targetH >= 1080) bitrateKbps = 4500;
    else if (targetH >= 720) bitrateKbps = 2500;
    else if (targetH >= 480) bitrateKbps = 1200;
    else if (targetH >= 360) bitrateKbps = 700;
    else if (targetH >= 240) bitrateKbps = 400;
    else bitrateKbps = 200;

    const fpsMultiplier = (fpsLimitEnabled && targetFps && targetFps > 30) ? (targetFps / 30) : 1;
    bitrateKbps = bitrateKbps * fpsMultiplier;

    const estimatedBytes = Math.round((bitrateKbps * 1000 / 8) * duration);
    if (estimatedBytes <= 0) {
      return { bytes: 0, formatted: 'Est. unavailable' };
    }
    return {
      bytes: estimatedBytes,
      formatted: `~${formatBytes(estimatedBytes)}`,
    };
  }

  const targetHeight = getTargetHeightForPreset(preset, formats);

  // Filter video formats matching target height and codec
  let matching = formats.filter((f) => {
    const effectiveH = getFormatEffectiveHeight(f);
    return effectiveH > 0 && effectiveH <= targetHeight;
  });

  if (matching.length === 0) {
    matching = formats;
  }

  // Exact resolution match preferred
  const maxH = Math.max(...matching.map((f) => getFormatEffectiveHeight(f)));
  const exactRes = matching.filter((f) => getFormatEffectiveHeight(f) === maxH);
  if (exactRes.length > 0) {
    matching = exactRes;
  }

  // Codec filtering
  const codecMatching = matching.filter((f) => matchesCodec(f.vcodec, codec));
  let finalCandidates = codecMatching.length > 0 ? codecMatching : matching;

  // FPS filtering if enabled
  if (fpsLimitEnabled && targetFps) {
    const fpsMatched = finalCandidates.filter((f) => Math.round(f.fps || 0) === targetFps);
    if (fpsMatched.length > 0) {
      finalCandidates = fpsMatched;
    }
  }

  // Pick highest quality candidate among the valid ones
  finalCandidates.sort((a, b) => {
    const wA = a.width || 0;
    const hA = a.height || 0;
    const effA = wA > 0 && hA > 0 ? Math.min(wA, hA) : hA;

    const wB = b.width || 0;
    const hB = b.height || 0;
    const effB = wB > 0 && hB > 0 ? Math.min(wB, hB) : hB;

    if (effB !== effA) return effB - effA;
    if ((b.fps || 0) !== (a.fps || 0)) return (b.fps || 0) - (a.fps || 0);
    return (b.tbr || b.vbr || 0) - (a.tbr || a.vbr || 0);
  });

  const selectedVideo = finalCandidates[0] || formats[0];

  // Video stream size
  let videoBytes = selectedVideo.filesize || selectedVideo.filesize_approx;
  if (!videoBytes || videoBytes <= 0) {
    let bRate = selectedVideo.vbr || selectedVideo.tbr;
    if (!bRate || bRate <= 0) {
      if (targetHeight >= 4320) bRate = 35000;
      else if (targetHeight >= 2160) bRate = 18000;
      else if (targetHeight >= 1440) bRate = 10000;
      else if (targetHeight >= 1080) bRate = 4500;
      else if (targetHeight >= 720) bRate = 2500;
      else if (targetHeight >= 480) bRate = 1200;
      else if (targetHeight >= 360) bRate = 700;
      else if (targetHeight >= 240) bRate = 400;
      else bRate = 200;
    }
    videoBytes = Math.round((bRate * 1000 / 8) * duration);
  }

  // Adjust for target FPS if lower than source FPS
  if (fpsLimitEnabled && targetFps && selectedVideo.fps && selectedVideo.fps > 0) {
    const sourceFps = Math.round(selectedVideo.fps);
    if (targetFps < sourceFps) {
      const ratio = targetFps / sourceFps;
      videoBytes = Math.round(videoBytes * Math.max(0.45, ratio));
    }
  }

  // Audio stream size (if video is video-only)
  let audioBytes = 0;
  if (selectedVideo.is_video_only) {
    const audioFormats = metadata.audio_formats || [];
    if (audioFormats.length > 0) {
      // Pick best audio stream
      const bestAudio = [...audioFormats].sort((a, b) => (b.abr || b.tbr || 0) - (a.abr || a.tbr || 0))[0];
      audioBytes = bestAudio.filesize || bestAudio.filesize_approx || 0;
      if (!audioBytes || audioBytes <= 0) {
        const abr = bestAudio.abr || bestAudio.tbr || 128;
        audioBytes = Math.round((abr * 1000 / 8) * duration);
      }
    } else {
      audioBytes = Math.round((128 * 1000 / 8) * duration);
    }
  }

  // Codec factor fine-tuning: H.265 / AV1 are ~25-30% more compact than H.264
  let totalBytes = videoBytes + audioBytes;
  if (codec === 'h265' || codec === 'av1') {
    // If not already in AV1/HEVC container
    if (selectedVideo.vcodec && !selectedVideo.vcodec.toLowerCase().includes('av01') && !selectedVideo.vcodec.toLowerCase().includes('hev')) {
      totalBytes = Math.round(totalBytes * 0.75);
    }
  }

  if (totalBytes <= 0) {
    return {
      bytes: 0,
      formatted: 'Est. unavailable',
    };
  }

  return {
    bytes: Math.max(1024, totalBytes),
    formatted: `~${formatBytes(totalBytes)}`,
  };
};

export const estimateAudioSize = (
  metadata: MediaMetadata,
  quality: AudioQuality,
  format: string
): { bytes: number; formatted: string } => {
  const duration = metadata.duration || 0;
  const audioFormats = metadata.audio_formats || [];

  const bestAudio = audioFormats.length > 0
    ? [...audioFormats].sort((a, b) => (b.abr || b.tbr || b.filesize || 0) - (a.abr || a.tbr || a.filesize || 0))[0]
    : undefined;

  let bitrateKbps = 160;
  if (quality === 'best') {
    if (bestAudio) {
      bitrateKbps = bestAudio.abr || bestAudio.tbr || 160;
    }
  } else {
    bitrateKbps = parseInt(quality, 10) || 192;
  }

  let totalBytes = duration > 0 ? Math.round((bitrateKbps * 1000 / 8) * duration) : 0;

  // Fallback to source format filesize if duration is missing (e.g. Instagram/TikTok)
  if (totalBytes <= 0 && bestAudio) {
    const directSize = bestAudio.filesize || bestAudio.filesize_approx || 0;
    if (directSize > 0) {
      totalBytes = bestAudio.is_audio_only ? directSize : Math.round(directSize * 0.25);
    }
  }

  // WAV format is uncompressed PCM: 16-bit 44.1kHz stereo = 1411.2 kbps
  if (format === 'wav' && duration > 0) {
    totalBytes = Math.round((1411.2 * 1000 / 8) * duration);
  }

  if (totalBytes <= 0) {
    return {
      bytes: 0,
      formatted: 'Est. unavailable',
    };
  }

  // Add ~100 KB ID3 cover & tags overhead
  totalBytes += 100 * 1024;

  return {
    bytes: Math.max(1024, totalBytes),
    formatted: `~${formatBytes(totalBytes)}`,
  };
};
