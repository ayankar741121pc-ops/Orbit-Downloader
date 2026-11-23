import yt_dlp
import datetime
import shutil
import static_ffmpeg
from typing import Dict, Any, List, Optional
from app.models.schemas import MediaMetadata, FormatDetail, ThumbnailDetail, PlaylistItem
from app.services.voiddl_client import voiddl_client

# Ensure static ffmpeg binaries are in PATH
try:
    static_ffmpeg.add_paths()
except Exception:
    pass

NODE_PATH = shutil.which("node") or shutil.which("nodejs") or "node"


def get_base_ydl_opts() -> Dict[str, Any]:
    opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "remote_components": ["ejs:github"],
    }
    if NODE_PATH:
        opts["js_runtimes"] = {"node": {"path": NODE_PATH}}
    return opts


def format_duration(seconds: Optional[float]) -> Optional[str]:
    if seconds is None:
        return None
    try:
        total_seconds = int(seconds)
        return str(datetime.timedelta(seconds=total_seconds))
    except Exception:
        return None


def normalize_vcodec(vcodec: Optional[str]) -> str:
    if not vcodec or vcodec == "none":
        return "none"
    v = vcodec.lower()
    if v.startswith("avc1") or "h264" in v:
        return "H.264 / AVC"
    if v.startswith("hev1") or v.startswith("hvc1") or "h265" in v or "hevc" in v:
        return "H.265 / HEVC"
    if v.startswith("vp9") or v.startswith("vp09"):
        return "VP9"
    if v.startswith("av01") or "av1" in v:
        return "AV1"
    return vcodec


def normalize_acodec(acodec: Optional[str]) -> str:
    if not acodec or acodec == "none":
        return "none"
    a = acodec.lower()
    if "opus" in a:
        return "OPUS"
    if "mp4a" in a or "aac" in a:
        return "AAC / M4A"
    if "mp3" in a:
        return "MP3"
    if "flac" in a:
        return "FLAC"
    if "vorbis" in a:
        return "Vorbis"
    return acodec


def extract_info(url: str, playlist_items: Optional[str] = None) -> MediaMetadata:
    ydl_opts = get_base_ydl_opts()
    ydl_opts["extract_flat"] = "in_playlist" if not playlist_items else False
    ydl_opts["skip_download"] = True
    ydl_opts["noplaylist"] = False

    if playlist_items:
        ydl_opts["playlist_items"] = playlist_items

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as e:
        err_msg = str(e)
        # If bot check or sign in triggered on standard client, try with android fallback
        if "bot" in err_msg.lower() or "sign in" in err_msg.lower():
            ydl_opts["extractor_args"] = {"youtube": {"player_client": ["android", "ios"]}}
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
        else:
            raise

    if not info:
        raise ValueError("Could not extract media metadata from the provided URL.")

    # Determine if playlist
    is_playlist = "entries" in info and bool(info["entries"])
    playlist_count = len(info["entries"]) if is_playlist else None
    playlist_items_list = []

    if is_playlist:
        for idx, entry in enumerate(info.get("entries", [])[:50]):  # Cap first 50 for preview
            if not entry:
                continue
            item_id = str(entry.get("id") or idx)
            item_title = entry.get("title") or f"Item {idx+1}"
            item_dur = entry.get("duration")
            item_thumb = entry.get("thumbnail") or (entry.get("thumbnails", [{}])[-1].get("url") if entry.get("thumbnails") else None)
            item_url = entry.get("webpage_url") or entry.get("url") or url
            playlist_items_list.append(PlaylistItem(
                id=item_id,
                title=item_title,
                duration=item_dur,
                thumbnail=item_thumb,
                url=item_url
            ))
        # If playlist, use first entry for formats preview if available, else primary info
        first_entry = info["entries"][0] if info["entries"] else {}
        formats_source = first_entry.get("formats", []) or info.get("formats", [])
        title = info.get("title") or "Playlist"
        thumbnail = info.get("thumbnail") or (playlist_items_list[0].thumbnail if playlist_items_list else None)
        uploader = info.get("uploader") or info.get("channel") or info.get("playlist_uploader")
        duration = None
        duration_str = None
    else:
        formats_source = info.get("formats", [])
        title = info.get("title") or "Untitled Media"
        thumbnail = info.get("thumbnail") or (info.get("thumbnails", [{}])[-1].get("url") if info.get("thumbnails") else None)
        uploader = info.get("uploader") or info.get("channel") or info.get("artist")
        duration = info.get("duration")
        duration_str = format_duration(duration)

    video_formats: List[FormatDetail] = []
    audio_formats: List[FormatDetail] = []
    available_resolutions_set = set()
    available_codecs_set = set()
    available_containers_set = set()
    available_audio_codecs_set = set()
    res_fps_dict: Dict[str, set] = {}
    res_codecs_dict: Dict[str, set] = {}

    for f in formats_source:
        f_id = str(f.get("format_id", ""))
        ext = f.get("ext", "")
        vcodec = f.get("vcodec")
        acodec = f.get("acodec")
        width = f.get("width")
        height = f.get("height")
        fps = f.get("fps")
        filesize = f.get("filesize")
        filesize_approx = f.get("filesize_approx")
        tbr = f.get("tbr")
        vbr = f.get("vbr")
        abr = f.get("abr")
        format_note = f.get("format_note")

        is_v_only = (vcodec and vcodec != "none") and (not acodec or acodec == "none")
        is_a_only = (acodec and acodec != "none") and (not vcodec or vcodec == "none")
        is_combo = (vcodec and vcodec != "none") and (acodec and acodec != "none")

        readable_v = normalize_vcodec(vcodec)
        readable_a = normalize_acodec(acodec)

        res_str = None
        if height and width:
            # Handle both landscape and vertical videos
            effective_dim = min(width, height) if height > width else height
            res_str = f"{effective_dim}p"
            if is_v_only or is_combo:
                available_resolutions_set.add(res_str)
        elif height:
            res_str = f"{height}p"
            if is_v_only or is_combo:
                available_resolutions_set.add(res_str)
        elif f.get("resolution"):
            r = f.get("resolution")
            if "x" in r:
                parts = r.split("x")
                try:
                    res_str = f"{parts[1]}p"
                    if is_v_only or is_combo:
                        available_resolutions_set.add(res_str)
                except Exception:
                    res_str = r
            else:
                res_str = r

        if is_v_only or is_combo:
            if readable_v != "none":
                available_codecs_set.add(readable_v)
            if ext:
                available_containers_set.add(ext.upper())

            if res_str:
                if fps:
                    try:
                        int_fps = int(round(float(fps)))
                        if int_fps > 0:
                            res_fps_dict.setdefault(res_str, set()).add(int_fps)
                    except Exception:
                        pass
                if readable_v and readable_v != "none":
                    res_codecs_dict.setdefault(res_str, set()).add(readable_v)

            video_formats.append(FormatDetail(
                format_id=f_id,
                ext=ext,
                resolution=res_str,
                width=width,
                height=height,
                fps=fps,
                vcodec=vcodec,
                acodec=acodec,
                filesize=filesize,
                filesize_approx=filesize_approx,
                tbr=tbr,
                vbr=vbr,
                abr=abr,
                format_note=format_note,
                is_video_only=is_v_only,
                is_audio_only=False,
                is_combo=is_combo,
                readable_codec=readable_v
            ))

        if is_a_only or is_combo:
            if readable_a != "none":
                available_audio_codecs_set.add(readable_a)

            audio_formats.append(FormatDetail(
                format_id=f_id,
                ext=ext,
                resolution=res_str,
                width=width,
                height=height,
                fps=fps,
                vcodec=vcodec,
                acodec=acodec,
                filesize=filesize,
                filesize_approx=filesize_approx,
                tbr=tbr,
                vbr=vbr,
                abr=abr,
                format_note=format_note,
                is_video_only=False,
                is_audio_only=is_a_only,
                is_combo=is_combo,
                readable_codec=readable_a
            ))

    # Parse thumbnails
    thumbnails_list: List[ThumbnailDetail] = []
    for thumb in info.get("thumbnails", []):
        t_url = thumb.get("url")
        if t_url:
            thumbnails_list.append(ThumbnailDetail(
                id=thumb.get("id"),
                url=t_url,
                width=thumb.get("width"),
                height=thumb.get("height"),
                resolution=thumb.get("resolution") or (f"{thumb.get('width')}x{thumb.get('height')}" if thumb.get("width") else None),
                preference=thumb.get("preference")
            ))

    # Sort resolutions descending
    def res_key(r: str) -> int:
        num = "".join(filter(str.isdigit, r))
        return int(num) if num else 0

    sorted_resolutions = sorted(list(available_resolutions_set), key=res_key, reverse=True)

    # Build final resolution to fps map (sorted descending)
    # Provides source native frame rates plus standard target frame rates (matching VOIDDL's engine capabilities)
    standard_fps_options = [60, 50, 30, 25, 24]
    resolution_fps_map: Dict[str, List[int]] = {}
    for r in sorted_resolutions:
        fps_set = set(res_fps_dict.get(r, set()))
        if not fps_set:
            fps_set.add(30)
        max_r_fps = max(fps_set)
        for s_fps in standard_fps_options:
            if s_fps <= max_r_fps:
                fps_set.add(s_fps)
        resolution_fps_map[r] = sorted(list(fps_set), reverse=True)

    # Build final resolution to codecs map
    resolution_codecs_map: Dict[str, List[str]] = {}
    for r in sorted_resolutions:
        c_set = res_codecs_dict.get(r, set())
        resolution_codecs_map[r] = sorted(list(c_set)) if c_set else sorted(list(available_codecs_set))

    # Subtitles
    subtitles = {}
    if "subtitles" in info:
        for lang, tracks in info["subtitles"].items():
            subtitles[lang] = [{"ext": t.get("ext"), "name": t.get("name")} for t in tracks]
    if "automatic_captions" in info:
        for lang, tracks in info["automatic_captions"].items():
            if lang not in subtitles:
                subtitles[f"{lang} (auto)"] = [{"ext": t.get("ext"), "name": t.get("name")} for t in tracks]

    # Chapters
    chapters = info.get("chapters")

    return MediaMetadata(
        id=str(info.get("id", "media")),
        title=title,
        uploader=uploader,
        duration=duration,
        duration_string=duration_str,
        thumbnail=thumbnail,
        description=info.get("description"),
        view_count=info.get("view_count"),
        webpage_url=info.get("webpage_url") or url,
        extractor=info.get("extractor"),
        is_playlist=is_playlist,
        playlist_count=playlist_count,
        playlist_items=playlist_items_list if is_playlist else None,
        available_resolutions=sorted_resolutions,
        available_codecs=sorted(list(available_codecs_set)),
        available_containers=sorted(list(available_containers_set)),
        available_audio_codecs=sorted(list(available_audio_codecs_set)),
        resolution_fps_map=resolution_fps_map,
        resolution_codecs_map=resolution_codecs_map,
        voiddl_available=voiddl_client.is_configured(),
        video_formats=video_formats,
        audio_formats=audio_formats,
        thumbnails=thumbnails_list,
        subtitles=subtitles,
        chapters=chapters
    )
