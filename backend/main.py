from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket
from fastapi.staticfiles import StaticFiles

from .pipe_client import PipeClient
from .routes import router
from .schema_parser import load_all_schemas
from .ws_handler import ws_pipe_endpoint

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
)
log = logging.getLogger(__name__)

PIPE_PATH = os.environ.get("USDR_PIPE_PATH", "usdr_debug_pipe")
SCHEMA_PATH = os.environ.get("USDR_SCHEMA_PATH", "/usr/share/usdr/hw")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: load YAML schemas
    log.info("Loading register schemas from %s", SCHEMA_PATH)
    app.state.schemas = load_all_schemas(SCHEMA_PATH)
    log.info("Loaded %d device schemas", len(app.state.schemas))

    # Create a shared PipeClient for REST endpoints
    app.state.pipe = PipeClient()
    try:
        await app.state.pipe.connect(PIPE_PATH)
        log.info("Connected to debug pipe: %s", PIPE_PATH)
    except Exception as e:
        log.warning("Could not connect to pipe %s: %s (REST will work without pipe)", PIPE_PATH, e)

    yield

    # Shutdown
    await app.state.pipe.close()


app = FastAPI(
    title="uSDR Web Control Panel",
    version="0.1.0",
    lifespan=lifespan,
)

# REST routes
app.include_router(router)


# WebSocket endpoint — shares the single pipe connection
@app.websocket("/ws/pipe")
async def ws_pipe(ws: WebSocket):
    await ws_pipe_endpoint(ws, app.state.pipe)


# Mount static files for frontend (if build exists)
frontend_dir = Path(__file__).parent.parent / "frontend" / "dist"
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")
