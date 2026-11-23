import os
import time
import logging
from pathlib import Path
from typing import Optional, Dict, Any, Callable
import httpx

logger = logging.getLogger("voiddl_client")

VOIDDL_BASE_URL = "https://voiddl.app"
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 DUSKSTREAM/1.0"


class VoidDLError(Exception):
    """Base exception for VOIDDL API errors"""
    pass


class VoidDLAuthError(VoidDLError):
    """Authentication failure or missing key"""
    pass


class VoidDLRateLimitError(VoidDLError):
    """Rate limit reached (429)"""
    pass


class VoidDLClient:
    def __init__(self, api_key: Optional[str] = None):
        self._api_key = (api_key or os.getenv("VOIDDL_API_KEY", "")).strip()

    def get_api_key(self) -> str:
        return self._api_key

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_headers(self) -> Dict[str, str]:
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        }
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        return headers

    def extract(self, url: str) -> Dict[str, Any]:
        """
        Calls POST https://voiddl.app/api/extract
        Returns metadata dict if successful, raises VoidDLError on failure.
        """
        if not self.is_configured():
            raise VoidDLAuthError("VOIDDL_API_KEY is not configured in backend environment.")

        endpoint = f"{VOIDDL_BASE_URL}/api/extract"
        headers = self._get_headers()
        payload = {"url": url}

        retries = 2
        for attempt in range(retries + 1):
            try:
                with httpx.Client(timeout=25.0) as client:
                    resp = client.post(endpoint, json=payload, headers=headers)

                if resp.status_code == 200:
                    return resp.json()
                elif resp.status_code == 401 or resp.status_code == 403:
                    raise VoidDLAuthError(f"VOIDDL authentication failed (HTTP {resp.status_code}): Invalid or expired API key.")
                elif resp.status_code == 429:
                    raise VoidDLRateLimitError("VOIDDL API rate limit exceeded (HTTP 429). Please wait or use native engine.")
                else:
                    if attempt < retries and resp.status_code in (500, 502, 503, 504):
                        time.sleep(1.0)
                        continue
                    raise VoidDLError(f"VOIDDL extraction failed with status {resp.status_code}: {resp.text[:200]}")
            except (httpx.TimeoutException, httpx.NetworkError) as e:
                if attempt < retries:
                    time.sleep(1.0)
                    continue
                raise VoidDLError(f"VOIDDL network/timeout error: {str(e)}")

        raise VoidDLError("VOIDDL extraction failed after retries.")

    def download_stream(
        self,
        url: str,
        format_id: str,
        filename: str,
        output_file_path: Path,
        progress_callback: Optional[Callable[[Dict[str, Any]], None]] = None,
        cancel_check: Optional[Callable[[], bool]] = None,
    ) -> Path:
        """
        Streams media bytes from GET https://voiddl.app/api/proxy directly to output_file_path.
        Reports progress and respects cancel_check.
        """
        if not self.is_configured():
            raise VoidDLAuthError("VOIDDL_API_KEY is not configured in backend environment.")

        endpoint = f"{VOIDDL_BASE_URL}/api/proxy"
        headers = self._get_headers()
        params = {
            "url": url,
            "format_id": format_id,
            "filename": filename,
        }

        output_file_path.parent.mkdir(parents=True, exist_ok=True)
        temp_file = output_file_path.with_suffix(output_file_path.suffix + ".vdl.part")

        try:
            with httpx.Client(timeout=60.0) as client:
                with client.stream("GET", endpoint, params=params, headers=headers) as resp:
                    if resp.status_code == 401 or resp.status_code == 403:
                        raise VoidDLAuthError(f"VOIDDL authentication failed (HTTP {resp.status_code})")
                    elif resp.status_code == 429:
                        raise VoidDLRateLimitError("VOIDDL proxy rate limit exceeded (HTTP 429)")
                    elif resp.status_code != 200:
                        raise VoidDLError(f"VOIDDL proxy error: HTTP {resp.status_code}")

                    total_bytes_header = resp.headers.get("content-length")
                    total_bytes = int(total_bytes_header) if total_bytes_header and total_bytes_header.isdigit() else None

                    downloaded_bytes = 0
                    start_time = time.time()
                    last_update_time = start_time

                    with open(temp_file, "wb") as f:
                        for chunk in resp.iter_bytes(chunk_size=128 * 1024):
                            if cancel_check and cancel_check():
                                raise Exception("Download cancelled by user")

                            f.write(chunk)
                            downloaded_bytes += len(chunk)

                            now = time.time()
                            if progress_callback and (now - last_update_time >= 0.4 or downloaded_bytes == total_bytes):
                                elapsed = max(0.001, now - start_time)
                                speed_raw = downloaded_bytes / elapsed
                                speed_mb = speed_raw / (1024 * 1024)
                                speed_str = f"{speed_mb:.1f} MB/s" if speed_mb >= 1 else f"{speed_raw / 1024:.0f} KB/s"

                                progress_pct = 0.0
                                eta_str = "--:--"
                                eta_raw = None
                                if total_bytes and total_bytes > 0:
                                    progress_pct = min(99.0, (downloaded_bytes / total_bytes) * 100.0)
                                    remaining = total_bytes - downloaded_bytes
                                    if speed_raw > 0:
                                        eta_raw = int(remaining / speed_raw)
                                        m, s = divmod(eta_raw, 60)
                                        h, m = divmod(m, 60)
                                        eta_str = f"{h:d}:{m:02d}:{s:02d}" if h > 0 else f"{m:02d}:{s:02d}"

                                progress_callback({
                                    "status": "downloading",
                                    "progress": round(progress_pct, 1),
                                    "speed": speed_str,
                                    "speed_raw": speed_raw,
                                    "eta": eta_str,
                                    "eta_raw": eta_raw,
                                    "total_bytes": total_bytes,
                                    "downloaded_bytes": downloaded_bytes,
                                    "filename": filename,
                                })
                                last_update_time = now

            if temp_file.exists():
                if output_file_path.exists():
                    try:
                        output_file_path.unlink()
                    except Exception:
                        pass
                temp_file.rename(output_file_path)

            return output_file_path

        except Exception as e:
            if temp_file.exists():
                try:
                    temp_file.unlink()
                except Exception:
                    pass
            raise e


# Global singleton instance
voiddl_client = VoidDLClient()
