import re
from pathlib import Path


def detect_platform(url: str) -> str:
    url = url.lower()
    if "fanbox.cc" in url:
        return "fanbox"
    if "fantia.jp" in url:
        return "fantia"
    if "pixiv.net" in url:
        return "pixiv"
    return "other"


def extract_creator_id(url: str, platform: str) -> str:
    """Best-effort extraction of a creator identifier from the URL."""
    if platform == "fanbox":
        m = re.search(r"fanbox\.cc/@([^/?#]+)", url)
        if m:
            return m.group(1)
        m = re.search(r"([^/?#]+)\.fanbox\.cc", url)
        if m:
            return m.group(1)
    if platform == "fantia":
        m = re.search(r"fanclubs/(\d+)", url)
        if m:
            return m.group(1)
    if platform == "pixiv":
        m = re.search(r"users?/(\d+)", url)
        if m:
            return m.group(1)
    # Fallback: use last path segment
    parts = url.rstrip("/").split("/")
    return parts[-1] if parts else "unknown"


def post_id_from_folder_name(name: str) -> str | None:
    """Extract post_id from folder name patterns like '[12345] Title' or '12345_title'."""
    m = re.match(r"^\[(\w+)\]", name)
    if m:
        return m.group(1)
    m = re.match(r"^(\d+)[_\s]", name)
    if m:
        return m.group(1)
    return None


def ensure_dir(path: str | Path) -> Path:
    p = Path(path)
    p.mkdir(parents=True, exist_ok=True)
    return p
