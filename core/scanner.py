"""
Orchestrates a creator scan: runs gallery-dl --simulate --dump-json,
groups metadata by post_id, persists to DB, and emits WebSocket events.
"""

import asyncio
import os
from typing import Any

from db import database as db
from core import runner
from core.paths import detect_platform


async def scan_creator(creator_db_id: int, ws_broadcast) -> dict[str, Any]:
    """
    Scan a creator. ws_broadcast is a coroutine callable: await ws_broadcast({...}).
    Returns summary dict.
    """
    creator = await db.get_creator(creator_db_id)
    if not creator:
        return {"error": "Creator not found"}

    settings = await db.get_all_settings()
    platform = creator["platform"]
    url = creator["url"]

    await ws_broadcast({"type": "scan_start", "creator_id": creator_db_id, "url": url})

    # Pre-flight: warn immediately if no cookie is configured for this platform
    cookie_val = settings.get(f"{platform}_cookie", "").strip()
    has_cookie = bool(cookie_val) and (
        os.path.isfile(cookie_val)
        or any("=" in p for p in cookie_val.split(";") if p.strip())
    )
    if not has_cookie:
        await ws_broadcast({
            "type": "scan_log",
            "creator_id": creator_db_id,
            "line": (
                f"[{platform}] WARNING: no cookie configured — "
                "go to Settings and paste your _session_id cookie. "
                "Without it, adult content and paid posts will fail."
            ),
            "is_error": True,
        })

    posts_seen: dict[str, dict] = {}  # post_id → aggregated metadata

    stop_event = asyncio.Event()
    _active_scans[creator_db_id] = stop_event

    try:
        async for kind, data in runner.scan_url(url, settings, platform, stop_event):
            if kind in ("log", "error"):
                await ws_broadcast({
                    "type": "scan_log",
                    "creator_id": creator_db_id,
                    "line": data["line"],
                    "is_error": kind == "error",
                })
                continue

            meta = data
            post_id = _extract_post_id(meta, platform)
            if not post_id:
                continue

            if post_id not in posts_seen:
                posts_seen[post_id] = {
                    "post_id": post_id,
                    "post_url": _build_post_url(meta, platform, creator),
                    "title": meta.get("title") or meta.get("post_title") or "",
                    "date": _extract_date(meta),
                    "file_count": 0,
                    "is_locked": bool(meta.get("restricted") or meta.get("is_paywall")),
                }
            posts_seen[post_id]["file_count"] += 1

            await ws_broadcast({
                "type": "scan_item",
                "creator_id": creator_db_id,
                "post_id": post_id,
                "title": posts_seen[post_id]["title"],
                "file_count": posts_seen[post_id]["file_count"],
            })
    finally:
        _active_scans.pop(creator_db_id, None)

    for p in posts_seen.values():
        await db.upsert_post(
            creator_db_id,
            p["post_id"],
            p["post_url"],
            p["title"],
            p["date"],
            p["file_count"],
            p["is_locked"],
        )

    await db.update_creator_scanned(creator_db_id)

    summary = {"creator_id": creator_db_id, "total": len(posts_seen)}
    await ws_broadcast({"type": "scan_complete", **summary})
    return summary


def stop_scan(creator_db_id: int):
    ev = _active_scans.get(creator_db_id)
    if ev:
        ev.set()


_active_scans: dict[int, asyncio.Event] = {}


# ── Helpers ───────────────────────────────────────────────────────────────────

def _extract_post_id(meta: dict, platform: str) -> str | None:
    for key in ("post_id", "id", "illust_id", "artwork_id"):
        v = meta.get(key)
        if v:
            return str(v)
    return None


def _extract_date(meta: dict) -> str | None:
    for key in ("date", "published", "updated", "created_at"):
        v = meta.get(key)
        if v:
            return str(v)[:10]  # keep YYYY-MM-DD
    return None


def _build_post_url(meta: dict, platform: str, creator: dict) -> str | None:
    post_id = _extract_post_id(meta, platform)
    if not post_id:
        return meta.get("_url")

    if platform == "fanbox":
        cid = creator.get("creator_id", "")
        return f"https://www.fanbox.cc/@{cid}/posts/{post_id}"
    if platform == "fantia":
        return f"https://fantia.jp/posts/{post_id}"
    if platform == "pixiv":
        return f"https://www.pixiv.net/artworks/{post_id}"
    return meta.get("_url")
