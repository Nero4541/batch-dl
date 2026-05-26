import asyncio
import os
import subprocess
import sys

from fastapi import APIRouter

router = APIRouter(prefix="/api/system", tags=["system"])


@router.post("/restart")
async def restart():
    asyncio.create_task(_do_restart())
    return {"status": "restarting"}


async def _do_restart():
    await asyncio.sleep(0.8)  # let the HTTP response be sent first
    subprocess.Popen([sys.executable] + sys.argv)
    os._exit(0)
