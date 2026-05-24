from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db import database as db
from core import downloader
from api.ws import manager

router = APIRouter(prefix="/api/downloads", tags=["downloads"])


class EnqueueRequest(BaseModel):
    post_db_ids: list[int]  # IDs from the posts table


@router.get("")
async def list_downloads(status: str | None = None):
    return await db.list_downloads(status=status)


@router.post("", status_code=201)
async def enqueue(body: EnqueueRequest):
    items = []
    for pid in body.post_db_ids:
        post = await db.get_post(pid)
        if not post:
            continue
        creator = await db.get_creator(post["creator_db_id"])
        if not creator or not post.get("post_url"):
            continue
        items.append({
            "creator_db_id": post["creator_db_id"],
            "post_db_id": pid,
            "post_id": post["post_id"],
            "post_title": post.get("title") or "",
            "url": post["post_url"],
            "output_dir": creator["download_dir"],
        })

    if not items:
        raise HTTPException(status_code=422, detail="No valid posts to enqueue")

    ids = await downloader.enqueue_posts(items)
    return {"queued": len(ids), "ids": ids}


@router.post("/start", status_code=202)
async def start_downloads():
    settings = await db.get_all_settings()
    await downloader.start_queue(manager.broadcast, settings)
    return {"status": "started"}


@router.post("/stop", status_code=202)
async def stop_downloads():
    await downloader.stop_queue()
    return {"status": "stopped"}


@router.delete("/completed", status_code=204)
async def clear_completed():
    await db.clear_completed_downloads()
