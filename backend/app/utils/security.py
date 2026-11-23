import ipaddress
import re
import socket
import urllib.parse
from pathlib import Path
from typing import Tuple


BLOCKED_NETWORKS = [
    ipaddress.ip_network("127.0.0.0/8"),      # Loopback
    ipaddress.ip_network("10.0.0.0/8"),       # Private RFC 1918
    ipaddress.ip_network("172.16.0.0/12"),    # Private RFC 1918
    ipaddress.ip_network("192.168.0.0/16"),   # Private RFC 1918
    ipaddress.ip_network("169.254.0.0/16"),   # Link-local / Cloud metadata
    ipaddress.ip_network("0.0.0.0/8"),        # Broadcast / default
    ipaddress.ip_network("100.64.0.0/10"),    # Carrier-grade NAT
    ipaddress.ip_network("::1/128"),          # IPv6 loopback
    ipaddress.ip_network("fc00::/7"),         # IPv6 unique local
    ipaddress.ip_network("fe80::/10"),        # IPv6 link-local
]


def validate_url_security(url_str: str) -> Tuple[bool, str]:
    """
    Validates URL scheme and checks destination IP against private and loopback networks to prevent SSRF.
    """
    if not url_str or not isinstance(url_str, str):
        return False, "URL cannot be empty."

    url_str = url_str.strip()
    try:
        parsed = urllib.parse.urlparse(url_str)
    except Exception as e:
        return False, f"Malformed URL: {e}"

    if parsed.scheme.lower() not in ("http", "https"):
        return False, "Only HTTP and HTTPS URLs are permitted."

    hostname = parsed.hostname
    if not hostname:
        return False, "Invalid or missing hostname in URL."

    # Check for localhost / numeric shortcuts
    lower_host = hostname.lower()
    if lower_host in ("localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal"):
        return False, "Access to local or internal loopback hosts is prohibited."

    # Resolve hostname to verify IP addresses
    try:
        # Getaddrinfo to check all IPv4 and IPv6 resolutions
        addr_info = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
        for family, _, _, _, sockaddr in addr_info:
            ip_str = sockaddr[0]
            ip_obj = ipaddress.ip_address(ip_str)

            # Check if IP falls inside any blocked subnet
            for blocked_net in BLOCKED_NETWORKS:
                if ip_obj in blocked_net:
                    return False, f"Access to private or restricted network address ({ip_str}) is prohibited."

            # Cloud provider metadata endpoints (e.g., 169.254.169.254)
            if ip_str == "169.254.169.254":
                return False, "Access to cloud metadata services is prohibited."

    except socket.gaierror:
        # If hostname does not resolve, yt-dlp might fail, but it's not a private SSRF
        pass
    except Exception as e:
        return False, f"Host validation error: {str(e)}"

    return True, ""


def sanitize_filename(filename: str) -> str:
    """
    Strips directory traversal, invalid Windows and POSIX characters.
    """
    if not filename:
        return "download"

    # Remove directory separators and null bytes
    clean = filename.replace("\\", "_").replace("/", "_").replace("\0", "")
    # Remove Windows reserved characters: < > : " / \ | ? *
    clean = re.sub(r'[<>:"/\\|?*]', '_', clean)
    # Strip leading/trailing dots and spaces
    clean = clean.strip(". ")
    # Ensure reasonable length
    if len(clean) > 200:
        stem = Path(clean).stem[:180]
        ext = Path(clean).suffix[:20]
        clean = f"{stem}{ext}"

    return clean or "download"
