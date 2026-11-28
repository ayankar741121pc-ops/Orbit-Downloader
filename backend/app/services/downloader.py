import os
import copy
import json
import shutil
import random
import subprocess
import urllib.request
from pathlib import Path
from typing import Dict, Any, Optional, Callable, Tuple, List
import static_ffmpeg
from PIL import Image
import yt_dlp
from app.services.voiddl_client import voiddl_client
from app.services.extractor import get_base_ydl_opts, get_cached_info, _extract_fallback_og_or_image, DEFAULT_UA

from app.models.schemas import (
    DownloadRequest,
    DownloadMode,
    QualityPreset,
    CodecPreference,
    AudioFormat,
    AudioQuality,
    VideoDownloadOptions,
)
from app.utils.security import sanitize_filename

try:
    static_ffmpeg.add_paths()
except Exception:
    pass

NODE_PATH = shutil.which("node") or shutil.which("nodejs") or "node"


class DownloadCancelledException(Exception):
    pass


def format_bytes(b: Optional[float]) -> str:
    if not b or b <= 0:
        return "0 B"
    for unit in ["B", "KB", "MB", "GB", "TB"]:
        if b < 1024.0:
            return f"{b:.1f} {unit}"
        b /= 1024.0
    return f"{b:.1f} PB"


def format_speed(bps: Optional[float]) -> str:
    if not bps or bps <= 0:
        return "0 B/s"
    return f"{format_bytes(bps)}/s"


def format_eta(seconds: Optional[Any]) -> str:
    if seconds is None:
        return "--:--"
    try:
        sec = int(round(float(seconds)))
        if sec < 0:
            return "--:--"
        m, s = divmod(sec, 60)
        h, m = divmod(m, 60)
        if h > 0:
            return f"{h:02d}:{m:02d}:{s:02d}"
        return f"{m:02d}:{s:02d}"
    except Exception:
        return "--:--"


def get_effective_height(f: Dict[str, Any]) -> int:
    h = f.get("height") or 0
    w = f.get("width") or 0
    if w and h:
        return min(w, h)
    if h:
        return h
    res = f.get("resolution")
    if res and isinstance(res, str):
        if "x" in res:
            try:
                parts = [int(p) for p in res.split("x") if p.isdigit()]
                if len(parts) == 2:
                    return min(parts[0], parts[1])
            except Exception:
                pass
        digits = "".join(filter(str.isdigit, res))
        if digits:
            return int(digits)
    return 0


def resolve_video_format_id(
    info: Dict[str, Any],
    video_opt: Optional[VideoDownloadOptions]
) -> Tuple[str, Dict[str, Any]]:
    """
    Selects the exact format ID(s) according to requested resolution and codec preference.
    Enforces that the downloaded resolution is never higher than the requested resolution.
    Returns format selector string (e.g. '312+258') and metadata dict.
    """
    formats = info.get("formats", [])
    if not formats:
        return "bestvideo+bestaudio/best", {}

    if video_opt and video_opt.format_mode == "custom" and video_opt.format_id:
        target_fmt = next((f for f in formats if str(f.get("format_id")) == str(video_opt.format_id)), None)
        if target_fmt and not target_fmt.get("acodec") or target_fmt.get("acodec") == "none":
            # Video only, append best audio
            audio_streams = [f for f in formats if f.get("acodec") and f.get("acodec") != "none" and (not f.get("vcodec") or f.get("vcodec") == "none")]
            audio_streams.sort(key=lambda x: (x.get("abr") or x.get("tbr") or 0), reverse=True)
            best_a = audio_streams[0]["format_id"] if audio_streams else "bestaudio"
            return f"{video_opt.format_id}+{best_a}", {"chosen_format_id": video_opt.format_id}
        return str(video_opt.format_id), {"chosen_format_id": video_opt.format_id}

    preset = video_opt.quality_preset if video_opt else QualityPreset.NORMAL
    codec_pref = video_opt.codec_preference if video_opt else CodecPreference.AUTO

    res_limit_map = {
        QualityPreset.P4320: 4320,
        QualityPreset.P2160: 2160,
        QualityPreset.P1440: 1440,
        QualityPreset.P1080: 1080,
        QualityPreset.NORMAL: 1080,
        QualityPreset.HIGH: 1440,
        QualityPreset.P720: 720,
        QualityPreset.P480: 480,
        QualityPreset.P360: 360,
        QualityPreset.BEST: 999999,
        QualityPreset.HIGHEST: 999999,
        QualityPreset.LOWEST: 0,
    }

    target_max_height = 1080
    if isinstance(preset, str):
        digits = "".join(filter(str.isdigit, preset))
        if digits:
            target_max_height = int(digits)
        elif preset.lower() in ("best", "highest"):
            target_max_height = 999999
        elif preset.lower() == "lowest":
            target_max_height = 0
    elif preset in res_limit_map:
        target_max_height = res_limit_map[preset]

    # 1. Collect video-capable formats
    video_formats = []
    for f in formats:
        vc = (f.get("vcodec") or "").lower()
        if not vc or vc == "none":
            continue
        eff_h = get_effective_height(f)
        video_formats.append((eff_h, f))

    if not video_formats:
        return "best", {}

    # If lowest requested, pick format with minimum height
    if preset == QualityPreset.LOWEST:
        video_formats.sort(key=lambda x: (x[0] if x[0] > 0 else 999999, x[1].get("tbr") or x[1].get("vbr") or 999999))
        chosen_v = video_formats[0][1]
        v_fid = chosen_v["format_id"]
        chosen_fps = int(round(chosen_v.get("fps") or 0))
        if not chosen_v.get("acodec") or chosen_v.get("acodec") == "none":
            audio_streams = [f for f in formats if f.get("acodec") and f.get("acodec") != "none"]
            audio_streams.sort(key=lambda x: (x.get("abr") or x.get("tbr") or 0))
            a_fid = audio_streams[0]["format_id"] if audio_streams else "worstaudio"
            return f"{v_fid}+{a_fid}", {"chosen_v": chosen_v, "chosen_fps": chosen_fps}
        return str(v_fid), {"chosen_v": chosen_v, "chosen_fps": chosen_fps}

    # 2. Filter formats where effective_height <= target_max_height
    # Rule 4: Never download a higher resolution than the selected maximum.
    matching_res = [vf for vf in video_formats if vf[0] <= target_max_height]
    if not matching_res:
        # If no format is <= target_max_height, use the closest available lower resolution
        video_formats.sort(key=lambda x: x[0])
        matching_res = [video_formats[0]]

    # Determine exact target resolution height
    actual_res_height = max(vf[0] for vf in matching_res)
    # Strictly lock down to formats matching this exact resolution
    candidate_formats = [vf for vf in matching_res if vf[0] == actual_res_height]

    # 3. Filter by Codec Preference
    codec_patterns = {
        CodecPreference.H264: ("avc1", "avc", "h264"),
        CodecPreference.H265: ("hev1", "hvc1", "hevc", "h265"),
        CodecPreference.VP9: ("vp9", "vp09"),
        CodecPreference.AV1: ("av01", "av1"),
    }

    codec_fallback_note = None

    if codec_pref != CodecPreference.AUTO and codec_pref in codec_patterns:
        prefixes = codec_patterns[codec_pref]
        matching_codec = [
            vf for vf in candidate_formats
            if any((vf[1].get("vcodec") or "").lower().startswith(p) or p in (vf[1].get("vcodec") or "").lower() for p in prefixes)
        ]
        if matching_codec:
            candidate_formats = matching_codec
        else:
            codec_fallback_note = f"Codec {codec_pref.value} unavailable at selected quality; closest stream used."

    # 4. FPS Selection
    # If FPS Limit is ON and target_fps is specified: select matching or closest FPS at this resolution.
    # If FPS Limit is OFF: automatically select the maximum FPS available at this exact resolution!
    fps_limit_on = bool(video_opt and video_opt.fps_limit_enabled and video_opt.target_fps)
    if fps_limit_on:
        target_fps = int(video_opt.target_fps)
        matching_fps = [
            vf for vf in candidate_formats
            if int(round(vf[1].get("fps") or 0)) == target_fps
        ]
        if matching_fps:
            candidate_formats = matching_fps
        else:
            candidate_formats.sort(key=lambda vf: abs(int(round(vf[1].get("fps") or 0)) - target_fps))
            closest_fps = int(round(candidate_formats[0][1].get("fps") or 0))
            candidate_formats = [vf for vf in candidate_formats if int(round(vf[1].get("fps") or 0)) == closest_fps]
    else:
        # FPS Limit OFF: Automatically select maximum FPS available for this exact resolution
        candidate_formats.sort(key=lambda vf: (vf[1].get("fps") or 0), reverse=True)
        max_fps = candidate_formats[0][1].get("fps") or 0
        candidate_formats = [vf for vf in candidate_formats if (vf[1].get("fps") or 0) >= (max_fps - 0.5)]

    # 5. Sort candidates by bitrate / filesize / quality:
    candidate_formats.sort(
        key=lambda x: (
            x[1].get("tbr") or x[1].get("vbr") or x[1].get("filesize") or x[1].get("filesize_approx") or 0
        ),
        reverse=True
    )

    best_v = candidate_formats[0][1]
    v_fid = best_v["format_id"]
    chosen_fps = int(round(best_v.get("fps") or 0))

    # 6. Audio stream pairing
    is_v_only = not best_v.get("acodec") or best_v.get("acodec") == "none"
    if is_v_only:
        audio_streams = [
            f for f in formats
            if f.get("acodec") and f.get("acodec") != "none" and (not f.get("vcodec") or f.get("vcodec") == "none")
        ]
        # Prefer non-DRC clean audio streams to prevent token/HTTP 403 blocks
        clean_audios = [f for f in audio_streams if "-drc" not in str(f.get("format_id", "")).lower()]
        if clean_audios:
            audio_streams = clean_audios
        # Prefer m4a if mp4 container requested, else highest abr
        target_container = (video_opt.container if video_opt else "mp4").lower()
        if target_container == "mp4":
            m4a_audios = [f for f in audio_streams if (f.get("ext") or "").lower() == "m4a"]
            if m4a_audios:
                m4a_audios.sort(key=lambda x: (x.get("abr") or x.get("tbr") or 0), reverse=True)
                best_a = m4a_audios[0]
            else:
                audio_streams.sort(key=lambda x: (x.get("abr") or x.get("tbr") or 0), reverse=True)
                best_a = audio_streams[0] if audio_streams else None
        else:
            audio_streams.sort(key=lambda x: (x.get("abr") or x.get("tbr") or 0), reverse=True)
            best_a = audio_streams[0] if audio_streams else None

        a_fid = best_a["format_id"] if best_a else "bestaudio"
        final_format_str = f"{v_fid}+{a_fid}"
        chosen_audio = best_a
    else:
        final_format_str = str(v_fid)
        chosen_audio = None

    meta = {
        "format_id": final_format_str,
        "video_format": best_v,
        "audio_format": chosen_audio,
        "codec_fallback_note": codec_fallback_note,
        "effective_height": get_effective_height(best_v),
        "chosen_fps": chosen_fps,
        "vcodec": best_v.get("vcodec"),
    }
    return final_format_str, meta


def probe_and_remux_media(
    file_path: Path,
    target_container: str,
    is_audio_mode: bool = False,
    target_fps: Optional[int] = None
) -> Tuple[Path, Dict[str, Any]]:
    """
    Inspects completed media file with ffprobe and ensures the output file has the actual requested container and FPS.
    If container conversion or FPS adaptation is required, runs FFmpeg.
    """
    ffprobe_bin = shutil.which("ffprobe")
    ffmpeg_bin = shutil.which("ffmpeg")

    probe_info = {}
    if ffprobe_bin and file_path.exists():
        try:
            cmd = [
                ffprobe_bin,
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                "-show_streams",
                str(file_path)
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
            if res.returncode == 0:
                probe_info = json.loads(res.stdout)
        except Exception as e:
            print(f"ffprobe inspection note: {e}")

    # Extract streams info
    streams = probe_info.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
    width = v_stream.get("width")
    height = v_stream.get("height")
    vcodec = v_stream.get("codec_name")
    acodec = a_stream.get("codec_name")

    # If audio mode or if the video stream is an attached picture (album art), suppress video stats
    is_attached_pic = bool(v_stream.get("disposition", {}).get("attached_pic"))
    if is_audio_mode or is_attached_pic:
        res_str = None
        vcodec = None
        final_fps = None
    else:
        res_str = f"{width}x{height}" if width and height else None
        # Calculate FPS
        final_fps = None
        r_frame_rate = v_stream.get("r_frame_rate") or v_stream.get("avg_frame_rate")
        if r_frame_rate and "/" in r_frame_rate:
            try:
                num, den = map(float, r_frame_rate.split("/"))
                if den > 0:
                    final_fps = int(round(num / den))
            except Exception:
                pass

    # Check container match
    target_clean = target_container.lower() if target_container != "auto" else file_path.suffix.lstrip(".").lower()
    current_ext = file_path.suffix.lstrip(".").lower()
    needs_container_change = (target_container != "auto" and current_ext != target_clean)
    needs_fps_change = (not is_audio_mode and bool(target_fps) and final_fps is not None and final_fps != target_fps)

    if (needs_fps_change or needs_container_change) and ffmpeg_bin:
        out_ext = target_clean if target_container != "auto" else current_ext
        proc_out = file_path.with_name(f"{file_path.stem}_proc.{out_ext}")

        ffmpeg_cmd = [
            ffmpeg_bin,
            "-y",
            "-i", str(file_path),
        ]

        if needs_fps_change:
            print(f"[FFmpeg] Adapting video FPS from {final_fps} to {target_fps} using fps filter.")
            ffmpeg_cmd.extend(["-filter:v", f"fps=fps={target_fps}"])
            if out_ext == "webm":
                ffmpeg_cmd.extend(["-c:v", "libvpx-vp9", "-crf", "28", "-b:v", "0", "-c:a", "copy"])
            else:
                ffmpeg_cmd.extend(["-c:v", "libx264", "-crf", "18", "-preset", "fast", "-c:a", "copy"])
        else:
            ffmpeg_cmd.extend(["-c", "copy"])

        ffmpeg_cmd.append(str(proc_out))

        try:
            p = subprocess.run(ffmpeg_cmd, capture_output=True, text=True, timeout=180)
            if p.returncode == 0 and proc_out.exists() and proc_out.stat().st_size > 0:
                try:
                    file_path.unlink()
                except Exception:
                    pass
                file_path = proc_out
                current_ext = out_ext

                # Re-probe with ffprobe after processing
                if ffprobe_bin:
                    try:
                        cmd = [
                            ffprobe_bin,
                            "-v", "quiet",
                            "-print_format", "json",
                            "-show_format",
                            "-show_streams",
                            str(file_path)
                        ]
                        res2 = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
                        if res2.returncode == 0:
                            pinfo2 = json.loads(res2.stdout)
                            v_s2 = next((s for s in pinfo2.get("streams", []) if s.get("codec_type") == "video"), {})
                            a_s2 = next((s for s in pinfo2.get("streams", []) if s.get("codec_type") == "audio"), {})
                            if not is_audio_mode and not bool(v_s2.get("disposition", {}).get("attached_pic")):
                                w2 = v_s2.get("width")
                                h2 = v_s2.get("height")
                                res_str = f"{w2}x{h2}" if w2 and h2 else res_str
                                vcodec = v_s2.get("codec_name") or vcodec
                                r_fr2 = v_s2.get("r_frame_rate") or v_s2.get("avg_frame_rate")
                                if r_fr2 and "/" in r_fr2:
                                    n2, d2 = map(float, r_fr2.split("/"))
                                    if d2 > 0:
                                        final_fps = int(round(n2 / d2))
                            acodec = a_s2.get("codec_name") or acodec
                    except Exception as e:
                        print(f"ffprobe re-inspection note: {e}")
            else:
                print(f"FFmpeg processing stderr: {p.stderr[:500] if p.stderr else 'unknown error'}")
        except Exception as e:
            print(f"FFmpeg processing notice: {e}")

    return file_path, {
        "final_resolution": res_str,
        "final_fps": final_fps,
        "final_codec": vcodec,
        "final_audio_codec": acodec,
        "final_container": current_ext.upper(),
        "file_size": file_path.stat().st_size if file_path.exists() else 0,
    }


def execute_download(
    job_id: str,
    req: DownloadRequest,
    work_dir: Path,
    progress_callback: Callable[[Dict[str, Any]], None],
    cancel_check: Callable[[], bool],
    unique_filename_generator: Optional[Callable[[str, str], str]] = None,
) -> Dict[str, Any]:
    work_dir.mkdir(parents=True, exist_ok=True)

    progress_state = {"max_pct": 10.0}

    def hook(d: Dict[str, Any]):
        if cancel_check():
            raise DownloadCancelledException("Download cancelled by user.")

        status_str = d.get("status")
        if status_str == "downloading":
            raw_total = d.get("total_bytes") or d.get("total_bytes_estimate") or req.estimated_size or 0
            raw_downloaded = d.get("downloaded_bytes") or 0
            total = int(round(float(raw_total))) if raw_total else 0
            downloaded = int(round(float(raw_downloaded))) if raw_downloaded else 0
            speed = d.get("speed") or 0
            eta = d.get("eta")

            if total > 50_000:
                pct = min(98.5, max(10.0, (downloaded / total * 100.0)))
            elif downloaded > 0:
                # Smooth asymptotic progress when CDN omits Content-Length or during tiny initial fragments
                pct = min(95.0, 15.0 + (downloaded / (downloaded + 3_000_000)) * 80.0)
            else:
                pct = 10.0

            # Keep progress strictly monotonic so multi-stream (video+audio) downloads never jump backwards
            pct = max(progress_state["max_pct"], pct)
            progress_state["max_pct"] = pct

            eta_val = int(round(float(eta))) if eta is not None else None

            progress_callback({
                "status": "downloading",
                "progress": round(pct, 1),
                "total_bytes": total,
                "downloaded_bytes": downloaded,
                "speed": format_speed(speed),
                "speed_raw": speed,
                "eta": format_eta(eta),
                "eta_raw": eta_val,
                "filename": os.path.basename(d.get("filename", "")),
            })
        elif status_str == "finished":
            progress_callback({
                "status": "processing",
                "progress": 99.0,
                "filename": os.path.basename(d.get("filename", "")),
            })

    def postprocessor_hook(d: Dict[str, Any]):
        if cancel_check():
            raise DownloadCancelledException("Download cancelled by user.")
        progress_callback({
            "status": "processing",
            "progress": 99.5,
        })

    # MODE: THUMBNAIL
    if req.mode == DownloadMode.THUMBNAIL:
        progress_callback({"status": "analyzing", "progress": 10.0})
        info = get_cached_info(req.url)
        if not info:
            base_opts = get_base_ydl_opts(req.url)
            base_opts["skip_download"] = True
            try:
                with yt_dlp.YoutubeDL(base_opts) as ydl:
                    info = ydl.extract_info(req.url, download=False)
            except Exception:
                info = None

        if info:
            title = info.get("title") or "thumbnail"
            thumbnails = info.get("thumbnails", [])
            thumb_url = info.get("thumbnail")
            if thumbnails:
                sorted_thumbs = sorted(
                    thumbnails,
                    key=lambda x: (x.get("preference", 0) or 0, x.get("width", 0) or 0),
                    reverse=True
                )
                thumb_url = sorted_thumbs[0].get("url") or thumb_url
            if not thumb_url and (info.get("ext") or "").lower() in ("jpg", "jpeg", "png", "webp", "gif", "avif") and info.get("url"):
                thumb_url = info["url"]
        else:
            fb = _extract_fallback_og_or_image(req.url)
            if not fb or not fb.thumbnails:
                raise ValueError("No thumbnail or image could be found for this URL.")
            title = fb.title or "image"
            thumb_url = fb.thumbnails[0].url

        safe_base = sanitize_filename(req.custom_filename or title)

        if not thumb_url:
            raise ValueError("No thumbnail image could be found for this media.")

        progress_callback({"status": "downloading", "progress": 50.0})

        temp_img_path = work_dir / "raw_thumb"
        req_headers = {"User-Agent": DEFAULT_UA}
        req_obj = urllib.request.Request(thumb_url, headers=req_headers)
        with urllib.request.urlopen(req_obj, timeout=15) as resp, open(temp_img_path, "wb") as f_out:
            shutil.copyfileobj(resp, f_out)

        progress_callback({"status": "processing", "progress": 80.0})

        target_format = (req.thumbnail_options.format if req.thumbnail_options else "original").lower()
        with Image.open(temp_img_path) as im:
            detected_fmt = im.format.lower() if im.format else "jpg"
            if target_format in ("jpg", "jpeg"):
                ext = "jpg"
            elif target_format == "png":
                ext = "png"
            elif target_format == "webp":
                ext = "webp"
            else:
                ext = detected_fmt
                if ext == "jpeg":
                    ext = "jpg"

            # Duplicate filename protection
            if unique_filename_generator:
                final_filename = unique_filename_generator(safe_base, ext)
            else:
                final_filename = f"{safe_base}.{ext}"

            final_path = work_dir / final_filename

            if target_format in ("jpg", "jpeg"):
                im_rgb = im.convert("RGB")
                im_rgb.save(final_path, "JPEG", quality=95)
            elif target_format == "png":
                im.save(final_path, "PNG", optimize=True)
            elif target_format == "webp":
                im.save(final_path, "WEBP", quality=95)
            else:
                im.save(final_path)

        if temp_img_path.exists():
            try:
                temp_img_path.unlink()
            except Exception:
                pass

        fsize = final_path.stat().st_size
        return {
            "title": title,
            "filename": final_filename,
            "file_path": str(final_path),
            "file_size": fsize,
            "thumbnail": thumb_url,
            "final_container": ext.upper(),
        }

    # Extract metadata first (or reuse 0ms cache from /extract) to resolve precise format IDs
    progress_callback({"status": "analyzing", "progress": 5.0})
    info = get_cached_info(req.url) if not req.playlist_indices else None
    used_cache = info is not None
    if not info:
        inspect_opts = get_base_ydl_opts(req.url)
        inspect_opts["skip_download"] = True
        with yt_dlp.YoutubeDL(inspect_opts) as ydl_inspect:
            info = ydl_inspect.extract_info(req.url, download=False)
            if not info:
                raise ValueError("Media extraction failed.")

    title = info.get("title") or "download"
    clean_base = sanitize_filename(req.custom_filename or title)
    thumbnail = info.get("thumbnail")

    # Target container
    if req.mode == DownloadMode.AUDIO:
        audio_opt = req.audio_options
        target_container = (audio_opt.convert_to if (audio_opt and audio_opt.convert_to and audio_opt.convert_to != "no_conversion") else "mp3").lower()
    else:
        video_opt = req.video_options
        target_container = (video_opt.container if video_opt else "mp4").lower()
        if video_opt and video_opt.remux_to_mkv:
            target_container = "mkv"

    # Reserve collision-free unique filename
    if unique_filename_generator:
        reserved_filename = unique_filename_generator(clean_base, target_container)
    else:
        reserved_filename = f"{clean_base}.{target_container}"

    stem_name = Path(reserved_filename).stem
    outtmpl = str(work_dir / f"{stem_name}.%(ext)s")

    ydl_opts: Dict[str, Any] = {
        **get_base_ydl_opts(req.url),
        "outtmpl": outtmpl,
        "progress_hooks": [hook],
        "postprocessor_hooks": [postprocessor_hook],
        "noplaylist": req.playlist_indices is None or len(req.playlist_indices) <= 1,
        "retries": req.retries,
    }

    if req.concurrent_fragments > 1:
        ydl_opts["concurrent_fragment_downloads"] = req.concurrent_fragments

    if req.speed_limit:
        ydl_opts["ratelimit"] = req.speed_limit

    if req.playlist_indices:
        ydl_opts["playlist_items"] = ",".join(map(str, req.playlist_indices))

    # AUDIO MODE
    if req.mode == DownloadMode.AUDIO:
        audio_opt = req.audio_options
        ydl_opts["format"] = "bestaudio/best"
        postprocessors = []

        convert_to = audio_opt.convert_to if (audio_opt and audio_opt.convert_to) else "mp3"
        quality_str = audio_opt.quality.value if (audio_opt and audio_opt.quality) else "best"

        if convert_to and convert_to != "no_conversion":
            pp_extract = {
                "key": "FFmpegExtractAudio",
                "preferredcodec": convert_to,
                "preferredquality": "0" if quality_str == "best" else quality_str,
            }
            postprocessors.append(pp_extract)

        supports_thumb = convert_to.lower() not in ("wav", "wave", "raw")
        if audio_opt and audio_opt.embed_thumbnail and supports_thumb:
            ydl_opts["writethumbnail"] = True
            postprocessors.append({"key": "FFmpegThumbnailsConvertor", "format": "jpg"})
            postprocessors.append({"key": "EmbedThumbnail"})

        if audio_opt and audio_opt.embed_metadata:
            ydl_opts["add_metadata"] = True

        if postprocessors:
            ydl_opts["postprocessors"] = postprocessors

    # VIDEO MODE
    engine_used = "DUSKSTREAM Native"
    meta = {}
    voiddl_downloaded = False

    if req.mode == DownloadMode.VIDEO:
        video_opt = req.video_options
        format_selector, meta = resolve_video_format_id(info, video_opt)
        ydl_opts["format"] = format_selector
        print(f"[Engine] Selected exact format: {format_selector} for quality {video_opt.quality_preset if video_opt else 'default'}")

        # Attempt VOIDDL Proxy if configured and engine_preference is voiddl or auto
        voiddl_preferred = (req.engine_preference or "auto") in ("voiddl", "auto")
        if voiddl_preferred and voiddl_client.is_configured():
            try:
                progress_callback({"status": "downloading", "progress": 10.0})
                target_fid = meta.get("video_format", {}).get("format_id")
                # VOIDDL proxy is suitable for combined formats or direct streams
                if target_fid and not meta.get("audio_format"):
                    out_path = work_dir / reserved_filename
                    voiddl_client.download_stream(
                        url=req.url,
                        format_id=str(target_fid),
                        filename=reserved_filename,
                        output_file_path=out_path,
                        progress_callback=progress_callback,
                        cancel_check=cancel_check,
                    )
                    if out_path.exists() and out_path.stat().st_size > 0:
                        voiddl_downloaded = True
                        engine_used = "VOIDDL"
                        print("[Engine] Download successfully completed via VOIDDL engine.")
            except Exception as e:
                print(f"[Engine] VOIDDL proxy download attempt failed: {e}. Falling back seamlessly to native yt-dlp.")
                voiddl_downloaded = False

        postprocessors = []

        if target_container and target_container != "auto":
            ydl_opts["merge_output_format"] = target_container
            ydl_opts["remux_video"] = target_container

        if video_opt and video_opt.embed_metadata:
            ydl_opts["add_metadata"] = True

        if video_opt and video_opt.preserve_chapters:
            ydl_opts["add_chapters"] = True

        if video_opt and video_opt.embed_subtitles:
            ydl_opts["writesubtitles"] = True
            ydl_opts["writeautomaticsub"] = True
            if video_opt.subtitle_lang:
                ydl_opts["subtitleslangs"] = [video_opt.subtitle_lang]
            postprocessors.append({"key": "FFmpegEmbedSubtitle"})
        elif video_opt and video_opt.download_subtitles_separately:
            ydl_opts["writesubtitles"] = True
            ydl_opts["writeautomaticsub"] = True
            if video_opt.subtitle_lang:
                ydl_opts["subtitleslangs"] = [video_opt.subtitle_lang]

        if video_opt and video_opt.sponsorblock:
            postprocessors.append({
                "key": "SponsorBlock",
                "categories": ["sponsor", "intro", "outro", "selfpromo", "preview"],
                "when": "after_filter"
            })

        if postprocessors:
            ydl_opts["postprocessors"] = postprocessors

    if not voiddl_downloaded:
        progress_callback({"status": "downloading", "progress": 10.0})
        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                if used_cache and not req.playlist_indices and "entries" not in info:
                    try:
                        ydl.process_ie_result(copy.deepcopy(info), download=True)
                    except Exception:
                        ydl.download([req.url])
                else:
                    ydl.download([req.url])
        except Exception as e:
            err_msg = str(e).lower()
            is_yt = "youtube.com" in req.url.lower() or "youtu.be" in req.url.lower()
            if is_yt and any(tok in err_msg for tok in ("bot", "sign in", "requested format", "reloaded", "only images")):
                fallback_opts = copy.deepcopy(ydl_opts)
                fallback_opts.pop("cookiefile", None)
                fallback_opts["extractor_args"] = {"youtube": {"player_client": ["android_vr", "visionos", "ios"]}}
                with yt_dlp.YoutubeDL(fallback_opts) as ydl:
                    ydl.download([req.url])
            else:
                raise

    # Locate downloaded files in work_dir
    downloaded_files = [
        f for f in work_dir.glob("*")
        if f.is_file() and not f.name.endswith(".part") and not f.name.endswith(".vdl.part") and not f.name.endswith(".ytdl") and not f.name.endswith(".temp")
    ]

    if not downloaded_files:
        raise FileNotFoundError("The expected output file was not found after processing.")

    # Sort by size to pick primary media file
    downloaded_files.sort(key=lambda x: x.stat().st_size, reverse=True)
    primary_file = downloaded_files[0]

    # Verify container and remux if needed
    is_audio = req.mode == DownloadMode.AUDIO
    target_fps_arg = None
    if req.mode == DownloadMode.VIDEO and req.video_options and req.video_options.fps_limit_enabled:
        target_fps_arg = req.video_options.target_fps

    final_file, probe_meta = probe_and_remux_media(
        primary_file,
        target_container,
        is_audio_mode=is_audio,
        target_fps=target_fps_arg
    )

    return {
        "title": title,
        "filename": final_file.name,
        "file_path": str(final_file),
        "file_size": final_file.stat().st_size,
        "thumbnail": thumbnail,
        "final_resolution": None if is_audio else probe_meta.get("final_resolution"),
        "final_fps": None if is_audio else (probe_meta.get("final_fps") or meta.get("chosen_fps")),
        "final_codec": probe_meta.get("final_audio_codec") if is_audio else probe_meta.get("final_codec"),
        "final_container": probe_meta.get("final_container"),
        "engine_used": engine_used,
    }
