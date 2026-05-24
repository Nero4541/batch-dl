"""
Download queue with configurable concurrency.
Fanbox and Pixiv are hard-capped at 1 concurrent worker to protect against bans.
"""

import asyncio
from typing import Any

from db import database as db
from core import runner

_PLATFORM_CONCURRENCY = {"fanbox": 1, "pixiv": 1, "fantia": 1}
_active_downloads: dict[int, asyncio.Task] = {}
_queue_task: asyncio.Task | None = None
_stop_event = asyncio.Event()


async def enqueue_posts(posts: list[dict]) -> list[int]:
    """Add posts to the download queue. Each post dict needs url, output_dir, etc."""
    ids = []
    for p in posts:
        dl_id = await db.add_download(
            creator_db_id=p["creator_db_id"],
            post_db_id=p.get("post_db_id"),
            post_id=p["post_id"],
            post_title=p.get("post_title", ""),
            url=p["url"],
            output_dir=p["output_dir"],
        )
        ids.append(dl_id)
    return ids


async def start_queue(ws_broadcast, settings: dict[str, str] | None = None):
    global _queue_task, _stop_event
    _stop_event.clear()
    if _queue_task and not _queue_task.done():
        return  # already running
    _queue_task = asyncio.create_task(_run_queue(ws_broadcast, settings or {}))


async def stop_queue():
    global _queue_task
    _stop_event.set()
    if _queue_task:
        _queue_task.cancel()
        try:
            await _queue_task
        except asyncio.CancelledError:
            pass
        _queue_task = None


async def _run_queue(ws_broadcast, settings: dict[str, str]):
    if not settings:
        settings = await db.get_all_settings()

    try:
        max_concurrent = int(settings.get("concurrent_downloads", "2"))
    except ValueError:
        max_concurrent = 2

    semaphore = asyncio.Semaphore(max_concurrent)

    while not _stop_event.is_set():
        pending = await db.list_downloads(status="pending")
        if not pending:
            await asyncio.sleep(1)
            continue

        tasks = []
        for dl in pending:
            if _stop_event.is_set():
                break
            t = asyncio.create_task(
                _download_one(dl, semaphore, ws_broadcast, settings)
            )
            _active_downloads[dl["id"]] = t
            tasks.append(t)

        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)


async def _download_one(dl: dict, semaphore: asyncio.Semaphore, ws_broadcast, settings: dict[str, str]):
    dl_id = dl["id"]
    platform = _detect_platform_from_url(dl["url"])

    # Platform-specific concurrency cap
    platform_cap = _PLATFORM_CONCURRENCY.get(platform, 99)
    effective_sem = semaphore if platform_cap >= 2 else asyncio.Semaphore(1)

    async with effective_sem:
        await db.update_download_status(dl_id, "downloading")
        await ws_broadcast({
            "type": "download_start",
            "download_id": dl_id,
            "post_id": dl["post_id"],
            "post_title": dl["post_title"],
        })

        error = None
        try:
            async for line in runner.download_url(
                dl["url"], dl["output_dir"], settings, platform, _stop_event
            ):
                await ws_broadcast({
                    "type": "download_progress",
                    "download_id": dl_id,
                    "line": line,
                })
        except Exception as e:
            error = str(e)

        status = "failed" if error else "done"
        await db.update_download_status(dl_id, status, error)
        await ws_broadcast({
            "type": "download_complete",
            "download_id": dl_id,
            "status": status,
            "error": error,
        })
    _active_downloads.pop(dl_id, None)


def _detect_platform_from_url(url: str) -> str:
    url = url.lower()
    if "fanbox" in url:
        return "fanbox"
    if "fantia" in url:
        return "fantia"
    if "pixiv" in url:
        return "pixiv"
    return "other"
