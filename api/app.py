from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from db.database import init_db
from api.ws import manager
from api.routes import creators, scan, downloads, crosscheck, settings, system

FRONTEND = Path(__file__).parent.parent / "frontend"


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="Batch-DL", version="0.1.0", lifespan=lifespan)

# API routers
app.include_router(creators.router)
app.include_router(scan.router)
app.include_router(downloads.router)
app.include_router(crosscheck.router)
app.include_router(settings.router)
app.include_router(system.router)


# WebSocket endpoint
@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            await ws.receive_text()  # keep-alive; client can send pings
    except WebSocketDisconnect:
        manager.disconnect(ws)


# Serve frontend
app.mount("/static", StaticFiles(directory=FRONTEND), name="static")


@app.get("/{full_path:path}", include_in_schema=False)
async def spa_fallback(full_path: str):
    return FileResponse(FRONTEND / "index.html")
