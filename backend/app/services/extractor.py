import os
import yt_dlp
import datetime
import re
import time
import copy
import shutil
import tempfile
import httpx
from urllib.parse import urlparse, parse_qs
from concurrent.futures import ThreadPoolExecutor, wait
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
DEFAULT_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

# Short-lived in-memory cache of raw yt-dlp info dicts so downloads skip duplicate extraction
_INFO_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
_INFO_CACHE_TTL = 600.0  # 10 minutes


def get_cached_info(url: str) -> Optional[Dict[str, Any]]:
    entry = _INFO_CACHE.get(url.strip())
    if not entry:
        return None
    ts, data = entry
    if time.time() - ts > _INFO_CACHE_TTL:
        _INFO_CACHE.pop(url.strip(), None)
        return None
    return copy.deepcopy(data)


def set_cached_info(url: str, info: Dict[str, Any]) -> None:
    if len(_INFO_CACHE) > 50:
        oldest_key = min(_INFO_CACHE, key=lambda k: _INFO_CACHE[k][0])
        _INFO_CACHE.pop(oldest_key, None)
    _INFO_CACHE[url.strip()] = (time.time(), copy.deepcopy(info))


def _is_youtube_url(url: str) -> bool:
    try:
        host = (urlparse((url or "").strip()).hostname or "").lower().rstrip(".")
    except Exception:
        return False
    return host == "youtu.be" or host == "youtube.com" or host.endswith(".youtube.com")


def _get_youtube_cookiefile_path() -> Optional[str]:
    """Optional YouTube-only cookies from YOUTUBE_COOKIES (never YTDLP_COOKIES or INSTAGRAM_COOKIES)."""
    yt_cookies = os.getenv("YOUTUBE_COOKIES", "").strip().replace("\r\n", "\n")
    if not yt_cookies:
        return None
    cookie_path = None
    try:
        fd, cookie_path = tempfile.mkstemp(prefix="duskstream_yt_", suffix=".txt")
        try:
            os.chmod(cookie_path, 0o600)
        except OSError:
            pass
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(yt_cookies + "\n")
        return cookie_path
    except Exception:
        if cookie_path and os.path.exists(cookie_path):
            try:
                os.unlink(cookie_path)
            except OSError:
                pass
        return None


def _get_cookiefile_path(url: str = "") -> Optional[str]:
    """Writes YTDLP_COOKIES or INSTAGRAM_COOKIES env var (Netscape format) to a temp file if configured.
    YouTube URLs use no cookies by default (matching Seal's cookie-optional behavior).
    """
    if _is_youtube_url(url):
        return None

    is_ig = "instagram.com" in (url or "").lower()
    ig_cookies = os.getenv("INSTAGRAM_COOKIES", "").strip()
    if is_ig and ig_cookies:
        cookies_env = ig_cookies.replace("\r\n", "\n")
        cookie_path = os.path.join(tempfile.gettempdir(), "duskstream_ig_cookies.txt")
    else:
        cookies_env = os.getenv("YTDLP_COOKIES", "").strip().replace("\r\n", "\n")
        if not cookies_env:
            return None
        cookie_path = os.path.join(tempfile.gettempdir(), "duskstream_ytdlp_cookies.txt")

    try:
        with open(cookie_path, "w", encoding="utf-8") as f:
            f.write(cookies_env + "\n")
    except Exception:
        return None
    return cookie_path


def run_ytdlp_with_youtube_strategy(url: str, ydl_opts: Dict[str, Any], action):
    """
    Runs a yt-dlp action using the shared YouTube extraction strategy:
    1. Non-YouTube URLs (e.g. Instagram) run directly with their existing options untouched.
    2. When YOUTUBE_COOKIES is not configured, try cookieless android_vr/visionos/ios directly first
       to avoid wasting latency on default clients, falling back to cookieless default clients if needed.
    3. When YOUTUBE_COOKIES is configured, try cookieless default clients -> android_vr/visionos/ios
       -> unique, permission-restricted YOUTUBE_COOKIES temp file (deleted in a finally block).
    """
    if not _is_youtube_url(url):
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            return action(ydl)

    cookieless_opts = copy.deepcopy(ydl_opts)
    cookieless_opts.pop("cookiefile", None)

    mobile_opts = copy.deepcopy(cookieless_opts)
    mobile_opts["extractor_args"] = {"youtube": {"player_client": ["android_vr", "visionos", "ios"]}}

    retry_tokens = (
        "bot",
        "sign in",
        "login",
        "requested format",
        "reloaded",
        "only images",
        "confirm you",
        "http error 403",
        "403",
        "forbidden",
    )
    auth_tokens = ("bot", "sign in", "login", "cookies", "confirm you", "http error 403", "403", "forbidden")

    has_yt_cookies = bool(os.getenv("YOUTUBE_COOKIES", "").strip())
    if not has_yt_cookies:
        try:
            with yt_dlp.YoutubeDL(mobile_opts) as ydl:
                return action(ydl)
        except Exception as first_err:
            if not any(tok in str(first_err).lower() for tok in retry_tokens):
                raise
            with yt_dlp.YoutubeDL(cookieless_opts) as ydl:
                return action(ydl)

    try:
        with yt_dlp.YoutubeDL(cookieless_opts) as ydl:
            return action(ydl)
    except Exception as first_err:
        if not any(tok in str(first_err).lower() for tok in retry_tokens):
            raise
        try:
            with yt_dlp.YoutubeDL(mobile_opts) as ydl:
                return action(ydl)
        except Exception as second_err:
            yt_cookiefile = _get_youtube_cookiefile_path() if any(tok in str(second_err).lower() for tok in auth_tokens) else None
            if not yt_cookiefile:
                raise

            try:
                cookie_opts = copy.deepcopy(cookieless_opts)
                cookie_opts["cookiefile"] = yt_cookiefile
                with yt_dlp.YoutubeDL(cookie_opts) as ydl:
                    return action(ydl)
            finally:
                try:
                    os.unlink(yt_cookiefile)
                except OSError:
                    pass


def get_base_ydl_opts(url: str = "") -> Dict[str, Any]:
    opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "geo_bypass": True,
        "source_address": "0.0.0.0",  # Force IPv4 to avoid 60s+ Windows IPv6 timeouts
        "retries": 2,
        "fragment_retries": 3,
        "extractor_retries": 1,
        "socket_timeout": 10,
        "remote_components": ["ejs:github"],
        "http_headers": {
            "User-Agent": DEFAULT_UA,
            "Accept-Language": "en-US,en;q=0.9",
        },
    }
    if NODE_PATH:
        opts["js_runtimes"] = {"node": {"path": NODE_PATH}}
    cookiefile = _get_cookiefile_path(url)
    if cookiefile:
        opts["cookiefile"] = cookiefile
    proxy_url = os.getenv("YTDLP_PROXY", "").strip()
    if proxy_url:
        opts["proxy"] = proxy_url
    return opts


def _probe_single_format_size(fmt: Dict[str, Any]) -> None:
    """
    Fast IPv4 HTTP HEAD / 1-byte Range probe to resolve Content-Length when yt-dlp
    omits filesize/filesize_approx (common on Instagram Reels, TikTok, Facebook, X, etc.).
    """
    url = fmt.get("url")
    if not url or not isinstance(url, str) or not url.startswith("http"):
        return
    lower_url = url.lower()
    if any(tok in lower_url for tok in (".m3u8", ".mpd", "manifest", "playlist", "googlevideo.com/api/manifest")):
        return

    headers = dict(fmt.get("http_headers") or {})
    if "User-Agent" not in headers:
        headers["User-Agent"] = DEFAULT_UA

    try:
        transport = httpx.HTTPTransport(local_address="0.0.0.0")
        with httpx.Client(timeout=1.5, follow_redirects=True, transport=transport) as client:
            resp = client.head(url, headers=headers)
            cl = resp.headers.get("content-length")
            if cl and cl.isdigit() and int(cl) > 0:
                fmt["filesize"] = int(cl)
                return

            # Fallback: 1-byte Range GET only if HEAD was rejected or omitted Content-Length
            if resp.status_code in (200, 206, 403, 405, 501):
                range_headers = {**headers, "Range": "bytes=0-0"}
                r_resp = client.get(url, headers=range_headers)
                cr = r_resp.headers.get("content-range")
                if cr and "/" in cr:
                    total_part = cr.split("/")[-1].strip()
                    if total_part.isdigit() and int(total_part) > 0:
                        fmt["filesize"] = int(total_part)
                        return
                r_cl = r_resp.headers.get("content-length")
                if r_resp.status_code == 200 and r_cl and r_cl.isdigit() and int(r_cl) > 0:
                    fmt["filesize"] = int(r_cl)
    except Exception:
        pass


def probe_missing_filesizes(formats_source: List[Dict[str, Any]], has_duration: bool = False) -> None:
    """
    Probes missing filesizes in parallel (max 2.0s total budget) so every resolution
    on Instagram/TikTok/Facebook/Pinterest shows its real size quickly.
    """
    # Pick up to 12 formats, prioritizing 1 per unique resolution so all resolutions get probed
    seen_res = set()
    prioritized: List[Dict[str, Any]] = []
    secondary: List[Dict[str, Any]] = []

    for f in formats_source:
        if f.get("filesize") or f.get("filesize_approx"):
            continue
        if has_duration and (f.get("tbr") or f.get("vbr")):
            # If yt-dlp already gave bitrate + duration, no need to burn network time probing
            continue
        url = f.get("url") or ""
        if not url.startswith("http"):
            continue
        lower_url = url.lower()
        if any(tok in lower_url for tok in (".m3u8", ".mpd", "manifest")):
            continue
        res_key = (f.get("height") or f.get("resolution"), bool(f.get("vcodec") and f.get("vcodec") != "none"))
        if res_key not in seen_res:
            seen_res.add(res_key)
            prioritized.append(f)
        else:
            secondary.append(f)

    candidates = (prioritized + secondary)[:12]
    if not candidates:
        return

    pool = ThreadPoolExecutor(max_workers=6)
    try:
        futures = [pool.submit(_probe_single_format_size, f) for f in candidates]
        wait(futures, timeout=2.0)
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def _extract_fallback_og_or_image(url: str) -> Optional[MediaMetadata]:
    """
    Fallback extractor for direct image URLs (.jpg/.png/.webp), Pinterest image pins,
    Instagram photo posts, and generic web pages with OpenGraph og:video / og:image tags.
    """
    try:
        transport = httpx.HTTPTransport(local_address="0.0.0.0")
        headers = {"User-Agent": DEFAULT_UA, "Accept": "text/html,application/xhtml+xml,image/*,*/*"}
        with httpx.Client(timeout=6.0, follow_redirects=True, transport=transport) as client:
            # Quick check for direct image URLs (or by extension if HEAD is blocked)
            parsed = urlparse(url)
            path_lower = parsed.path.lower()
            is_img_ext = any(path_lower.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif"))
            try:
                head = client.head(url, headers=headers)
                ctype = (head.headers.get("content-type") or "").lower()
            except Exception:
                ctype = ""

            if ctype.startswith("image/") or is_img_ext:
                name = parsed.path.rstrip("/").split("/")[-1] or "Image"
                return MediaMetadata(
                    id="direct-image",
                    title=name,
                    uploader=parsed.netloc,
                    thumbnail=url,
                    webpage_url=url,
                    extractor="DirectImage",
                    thumbnails=[ThumbnailDetail(id="original", url=url)],
                    video_formats=[],
                    audio_formats=[],
                )

            resp = client.get(url, headers=headers)
            if resp.status_code >= 400:
                return None
            html = resp.text[:250_000]
    except Exception:
        return None

    def find_meta(prop: str) -> Optional[str]:
        m = re.search(
            rf'<meta[^>]+(?:property|name)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']+)["\']',
            html,
            re.IGNORECASE,
        )
        if not m:
            m = re.search(
                rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{re.escape(prop)}["\']',
                html,
                re.IGNORECASE,
            )
        return m.group(1).strip() if m else None

    og_title = find_meta("og:title") or find_meta("twitter:title")
    if not og_title:
        t_m = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        og_title = re.sub(r"\s+", " ", t_m.group(1)).strip() if t_m else urlparse(url).netloc

    og_video = find_meta("og:video:secure_url") or find_meta("og:video:url") or find_meta("og:video")
    og_image = find_meta("og:image:secure_url") or find_meta("og:image") or find_meta("twitter:image")

    if not og_video and not og_image:
        return None

    domain = urlparse(url).netloc.replace("www.", "")
    video_formats: List[FormatDetail] = []
    resolutions: List[str] = []
    if og_video and og_video.startswith("http"):
        # Probe video size
        v_fmt: Dict[str, Any] = {"url": og_video}
        _probe_single_format_size(v_fmt)
        video_formats.append(
            FormatDetail(
                format_id="og-video",
                ext="mp4",
                resolution="720p",
                width=720,
                height=720,
                filesize=v_fmt.get("filesize"),
                is_combo=True,
                readable_codec="H.264 / AVC",
            )
        )
        resolutions = ["720p"]

    thumbnails = [ThumbnailDetail(id="og-image", url=og_image)] if og_image else []
    return MediaMetadata(
        id="web-media",
        title=og_title[:160] if og_title else "Web Media",
        uploader=domain,
        thumbnail=og_image,
        webpage_url=url,
        extractor=domain.split(".")[0].capitalize(),
        available_resolutions=resolutions,
        available_containers=["MP4"] if video_formats else [],
        video_formats=video_formats,
        audio_formats=[],
        thumbnails=thumbnails,
    )


def format_duration(seconds: Optional[float]) -> Optional[str]:
    if seconds is None:
        return None
    try:
        total_seconds = int(seconds)
        return str(datetime.timedelta(seconds=total_seconds))
    except Exception:
        return None


_YOUTUBE_TIER_PATTERN = re.compile(
    r"\b(4320|2160|1440|1080|720|480|360|240|144)p(?:\d+)?\b",
    re.IGNORECASE,
)

_YOUTUBE_LONGER_DIM_TIER = {
    7680: "4320p",
    3840: "2160p",
    2560: "1440p",
    1920: "1080p",
    1280: "720p",
    854: "480p",
    640: "360p",
    426: "240p",
    256: "144p",
}


def _resolve_youtube_tier(
    width: Optional[int],
    height: Optional[int],
    format_note: Optional[str],
) -> Optional[str]:
    """Resolves YouTube's standard quality tier from format_note first, then exact longer-dimension mapping."""
    if format_note:
        m = _YOUTUBE_TIER_PATTERN.search(str(format_note))
        if m:
            return f"{m.group(1)}p"

    if width and height:
        longer_dim = max(width, height)
        if longer_dim in _YOUTUBE_LONGER_DIM_TIER:
            return _YOUTUBE_LONGER_DIM_TIER[longer_dim]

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
    ydl_opts = get_base_ydl_opts(url)
    is_single_yt_video_with_list = False
    if _is_youtube_url(url) and not playlist_items:
        qs = parse_qs(urlparse(url).query)
        is_single_yt_video_with_list = bool(qs.get("v")) and bool(qs.get("list"))

    ydl_opts["extract_flat"] = False if (playlist_items or is_single_yt_video_with_list) else "in_playlist"
    ydl_opts["skip_download"] = True
    ydl_opts["noplaylist"] = True if is_single_yt_video_with_list else False

    if playlist_items:
        ydl_opts["playlist_items"] = playlist_items

    try:
        info = run_ytdlp_with_youtube_strategy(
            url,
            ydl_opts,
            lambda ydl: ydl.extract_info(url, download=False),
        )
    except Exception:
        if _is_youtube_url(url):
            raise
        # Fallback for direct image URLs, Pinterest image pins, Instagram photos, or OpenGraph pages
        fallback_meta = _extract_fallback_og_or_image(url)
        if fallback_meta:
            return fallback_meta
        raise

    if not info:
        fallback_meta = _extract_fallback_og_or_image(url)
        if fallback_meta:
            return fallback_meta
        raise ValueError("Could not extract media metadata from the provided URL.")

    if not playlist_items:
        set_cached_info(url, info)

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
        title = info.get("title") or first_entry.get("title") or "Playlist"
        thumbnail = info.get("thumbnail") or (playlist_items_list[0].thumbnail if playlist_items_list else None)
        uploader = info.get("uploader") or info.get("channel") or info.get("playlist_uploader") or first_entry.get("uploader")
        duration = info.get("duration") or (first_entry.get("duration") if playlist_count == 1 else None)
        duration_str = format_duration(duration)
    else:
        formats_source = info.get("formats", [])
        if not formats_source and info.get("url"):
            formats_source = [info]
        title = info.get("title") or "Untitled Media"
        thumbnail = info.get("thumbnail") or (info.get("thumbnails", [{}])[-1].get("url") if info.get("thumbnails") else None)
        uploader = info.get("uploader") or info.get("channel") or info.get("artist")
        duration = info.get("duration")
        duration_str = format_duration(duration)

    # Probe exact Content-Length via HTTP HEAD/Range when yt-dlp omits filesize (Instagram Reels, TikTok, X, etc.)
    if formats_source:
        probe_missing_filesizes(formats_source, has_duration=bool(duration))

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

        is_youtube = _is_youtube_url(url)
        res_str = None
        if is_youtube and (is_v_only or is_combo):
            res_str = _resolve_youtube_tier(width, height, format_note)
            if res_str:
                available_resolutions_set.add(res_str)

        if not res_str:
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

    # Support direct image URLs matched by yt-dlp's generic extractor
    if not thumbnails_list and (info.get("ext") or "").lower() in ("jpg", "jpeg", "png", "webp", "gif", "avif") and info.get("url"):
        img_direct = info["url"]
        thumbnail = thumbnail or img_direct
        thumbnails_list.append(ThumbnailDetail(id="original", url=img_direct))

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
