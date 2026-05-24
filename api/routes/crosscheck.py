from fastapi import APIRouter, HTTPException

from db import database as db
from core.crosscheck import crosscheck_creator

router = APIRouter(prefix="/api/crosscheck", tags=["crosscheck"])


@router.post("/{creator_id}")
async def run_crosscheck(creator_id: int):
    c = await db.get_creator(creator_id)
    if not c:
        raise HTTPException(status_code=404, detail="Creator not found")
    return await crosscheck_creator(creator_id)
