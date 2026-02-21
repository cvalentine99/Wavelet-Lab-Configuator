from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from fastapi.responses import PlainTextResponse

from .ini_handler import export_ini, import_ini
from .models import DeviceInfo, IniExportRequest, IniImportResponse, RegisterSchema
from .pipe_client import PipeClient

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api")


def _get_pipe(request: Request) -> PipeClient:
    return request.app.state.pipe


def _get_schemas(request: Request) -> dict[str, RegisterSchema]:
    return request.app.state.schemas


@router.get("/devices")
async def list_devices(request: Request) -> list[DeviceInfo]:
    """Discover hardware register devices.

    Lists all devices from loaded YAML schemas. If the pipe is connected,
    filters to only devices whose bus paths are present on the hardware.
    Without a pipe connection, returns all known schemas.
    """
    schemas = _get_schemas(request)
    pipe = _get_pipe(request)

    available_paths: set[str] = set()
    if pipe.connected:
        try:
            available_paths = set(await pipe.ls("/debug/hw/*"))
        except Exception as e:
            log.warning("Could not list hardware paths: %s", e)

    devices: list[DeviceInfo] = []
    for schema in schemas.values():
        device = schema.device
        if available_paths:
            if device.busPath in available_paths:
                devices.append(device)
            elif "*" in device.busPath:
                # Resolve wildcard (e.g. /debug/hw/lms8001/*/reg) to first
                # matching real path so the frontend never sees a *.
                prefix = device.busPath.split("*")[0]
                suffix = device.busPath.split("*")[1]
                for p in available_paths:
                    if p.startswith(prefix) and p.endswith(suffix):
                        resolved = device.model_copy(update={"busPath": p})
                        devices.append(resolved)
                        break
        else:
            devices.append(device)

    return devices


@router.get("/devices/{device_id}/schema")
async def get_device_schema(device_id: str, request: Request) -> RegisterSchema:
    """Return the parsed register schema for a specific device."""
    schemas = _get_schemas(request)

    # Try exact match first, then try matching by name pattern
    if device_id in schemas:
        return schemas[device_id]

    # Handle instance suffixes like "lms7002m_0" → "lms7002m"
    base_id = device_id.rsplit("_", 1)[0] if "_" in device_id else device_id
    if base_id in schemas:
        return schemas[base_id]

    raise HTTPException(status_code=404, detail=f"Device schema not found: {device_id}")


@router.get("/properties")
async def list_properties(request: Request) -> dict[str, list[str]]:
    """List all /dm/* parameter paths."""
    pipe = _get_pipe(request)
    if not pipe.connected:
        raise HTTPException(status_code=503, detail="Pipe not connected")

    paths: list[str] = []
    for pattern in ["/dm/sdr/*", "/dm/rate/*", "/dm/power/*", "/dm/sensor/*",
                    "/dm/revision", "/dm/debug/*"]:
        try:
            found = await pipe.ls(pattern)
            paths.extend(found)
        except Exception:
            pass

    return {"paths": paths}


@router.get("/sensors")
async def list_sensors(request: Request) -> dict[str, list[str]]:
    """List all /dm/sensor/* paths."""
    pipe = _get_pipe(request)
    if not pipe.connected:
        raise HTTPException(status_code=503, detail="Pipe not connected")

    try:
        paths = await pipe.ls("/dm/sensor/*")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return {"paths": paths}


@router.post("/ini/export")
async def ini_export(body: IniExportRequest) -> PlainTextResponse:
    """Generate an INI file from a register map and return as download."""
    content = export_ini(body.deviceId, body.registers)
    filename = f"{body.deviceId}_registers.ini"
    return PlainTextResponse(
        content=content,
        media_type="text/plain",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/ini/import")
async def ini_import(file: UploadFile = File(...)) -> IniImportResponse:
    """Parse an uploaded INI file and return address→value map."""
    content = await file.read()
    text = content.decode("utf-8")
    registers = import_ini(text)
    return IniImportResponse(registers=registers)
