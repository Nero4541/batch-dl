from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db import database as db
from core.paths import detect_platform, extract_creator_id, ensure_dir

router = APIRouter(prefix="/api/creators", tags=["creators"])


class AddCreatorRequest(BaseModel):
    url: str
    display_name: str = ""
    download_dir: str = ""


@router.get("")
async def list_creators():
    return await db.list_creators()


@router.post("", status_code=201)
async def add_creator(body: AddCreatorRequest):
    url = body.url.strip()
    platform = detect_platform(url)
    creator_id = extract_creator_id(url, platform)

    if not body.download_dir:
        default_dir = await db.get_setting("default_download_dir") or "."
        import os
        download_dir = os.path.join(default_dir, platform, creator_id)
    else:
        download_dir = body.download_dir

    ensure_dir(download_dir)

    try:
        row_id = await db.add_creator(
            url=url,
            platform=platform,
            creator_id=creator_id,
            display_name=body.display_name or creator_id,
            download_dir=download_dir,
        )
    except Exception as e:
        if "UNIQUE" in str(e):
            raise HTTPException(status_code=409, detail="Creator already exists")
        raise HTTPException(status_code=500, detail=str(e))

    return await db.get_creator(row_id)


@router.get("/{creator_id}")
async def get_creator(creator_id: int):
    c = await db.get_creator(creator_id)
    if not c:
        raise HTTPException(status_code=404)
    return c


@router.delete("/{creator_id}", status_code=204)
async def delete_creator(creator_id: int):
    await db.delete_creator(creator_id)
