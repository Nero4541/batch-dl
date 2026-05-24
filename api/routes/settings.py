from fastapi import APIRouter
from pydantic import BaseModel

from db import database as db

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def get_settings():
    return await db.get_all_settings()


class SettingsUpdate(BaseModel):
    updates: dict[str, str]


@router.put("")
async def update_settings(body: SettingsUpdate):
    await db.update_settings(body.updates)
    return await db.get_all_settings()
