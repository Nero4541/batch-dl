import asyncio
from fastapi import APIRouter, HTTPException

from db import database as db
from core import scanner
from api.ws import manager

router = APIRouter(prefix="/api/scan", tags=["scan"])

_scan_tasks: dict[int, asyncio.Task] = {}


@router.post("/{creator_id}", status_code=202)
async def start_scan(creator_id: int):
    c = await db.get_creator(creator_id)
    if not c:
        raise HTTPException(status_code=404, detail="Creator not found")

    if creator_id in _scan_tasks and not _scan_tasks[creator_id].done():
        raise HTTPException(status_code=409, detail="Scan already in progress")

    task = asyncio.create_task(
        scanner.scan_creator(creator_id, manager.broadcast)
    )
    _scan_tasks[creator_id] = task
    task.add_done_callback(lambda _: _scan_tasks.pop(creator_id, None))
    return {"status": "started", "creator_id": creator_id}


@router.delete("/{creator_id}", status_code=204)
async def stop_scan(creator_id: int):
    scanner.stop_scan(creator_id)
    t = _scan_tasks.pop(creator_id, None)
    if t:
        t.cancel()


@router.get("/{creator_id}/status")
async def scan_status(creator_id: int):
    running = creator_id in _scan_tasks and not _scan_tasks[creator_id].done()
    return {"creator_id": creator_id, "running": running}


@router.get("/{creator_id}/posts")
async def get_posts(creator_id: int):
    return await db.list_posts(creator_id)
