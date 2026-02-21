from __future__ import annotations

import asyncio
import json
import logging
from collections import defaultdict

from fastapi import WebSocket, WebSocketDisconnect

from .pipe_client import PipeClient

log = logging.getLogger(__name__)

ERRNO_NAMES = {
    -1: "EPERM", -2: "ENOENT", -5: "EIO", -9: "EBADF",
    -12: "ENOMEM", -13: "EACCES", -14: "EFAULT", -16: "EBUSY",
    -19: "ENODEV", -22: "EINVAL", -28: "ENOSPC", -95: "ENOTSUP",
}


class SubscriptionManager:
    """Manages periodic polling subscriptions for one WebSocket client."""

    def __init__(self, pipe: PipeClient, ws: WebSocket) -> None:
        self._pipe = pipe
        self._ws = ws
        self._subscriptions: dict[int, set[str]] = defaultdict(set)
        self._tasks: dict[int, asyncio.Task] = {}

    def subscribe(self, paths: list[str], interval_ms: int) -> None:
        self._subscriptions[interval_ms].update(paths)
        if interval_ms not in self._tasks:
            self._tasks[interval_ms] = asyncio.create_task(
                self._poll_loop(interval_ms)
            )

    def unsubscribe(self, paths: list[str]) -> None:
        for interval_ms in list(self._subscriptions):
            self._subscriptions[interval_ms] -= set(paths)
            if not self._subscriptions[interval_ms]:
                del self._subscriptions[interval_ms]
                task = self._tasks.pop(interval_ms, None)
                if task:
                    task.cancel()

    def cancel_all(self) -> None:
        for task in self._tasks.values():
            task.cancel()
        self._tasks.clear()
        self._subscriptions.clear()

    async def _poll_loop(self, interval_ms: int) -> None:
        interval_sec = interval_ms / 1000.0
        try:
            while True:
                await asyncio.sleep(interval_sec)
                paths = list(self._subscriptions.get(interval_ms, []))
                if not paths:
                    break

                data: dict[str, int] = {}
                for path in paths:
                    try:
                        ok, value = await self._pipe.get(path)
                        if ok:
                            data[path] = value
                    except Exception:
                        pass

                if data:
                    try:
                        await self._ws.send_text(
                            json.dumps({"type": "sensor", "data": data})
                        )
                    except Exception:
                        break
        except asyncio.CancelledError:
            pass


async def _send_value(ws: WebSocket, path: str, ok: bool, value: int) -> None:
    """Send a value or error response for a pipe get/set/setget result."""
    if ok:
        await ws.send_text(json.dumps({
            "type": "value",
            "path": path,
            "value": f"{value:016x}",
            "ok": True,
        }))
    else:
        await ws.send_text(json.dumps({
            "type": "error",
            "path": path,
            "errno": value,
            "message": ERRNO_NAMES.get(value, f"errno={value}"),
        }))


async def _send_error(ws: WebSocket, path: str, message: str) -> None:
    """Send an exception-sourced error response."""
    await ws.send_text(json.dumps({
        "type": "error",
        "path": path,
        "errno": -1,
        "message": message,
    }))


async def _handle_ls(pipe: PipeClient, ws: WebSocket, msg: dict) -> None:
    pattern = msg.get("pattern", "*")
    try:
        paths = await pipe.ls(pattern)
        await ws.send_text(json.dumps({
            "type": "ls",
            "pattern": pattern,
            "count": len(paths),
            "paths": paths,
        }))
    except Exception as e:
        await _send_error(ws, pattern, str(e))


async def _handle_get(pipe: PipeClient, ws: WebSocket, msg: dict) -> None:
    path = msg["path"]
    try:
        ok, value = await pipe.get(path)
        await _send_value(ws, path, ok, value)
    except Exception as e:
        await _send_error(ws, path, str(e))


async def _handle_set(pipe: PipeClient, ws: WebSocket, msg: dict) -> None:
    path = msg["path"]
    try:
        ok, value = await pipe.set(path, int(msg["value"], 16))
        await _send_value(ws, path, ok, value)
    except Exception as e:
        await _send_error(ws, path, str(e))


async def _handle_setget(pipe: PipeClient, ws: WebSocket, msg: dict) -> None:
    path = msg["path"]
    try:
        ok, value = await pipe.setget(path, int(msg["value"], 16))
        await _send_value(ws, path, ok, value)
    except Exception as e:
        await _send_error(ws, path, str(e))


_HANDLERS = {
    "ls": _handle_ls,
    "get": _handle_get,
    "set": _handle_set,
    "setget": _handle_setget,
}


async def ws_pipe_endpoint(ws: WebSocket, pipe: PipeClient) -> None:
    """WebSocket endpoint using a shared PipeClient.

    The pipe has very limited connection slots, so all WS clients and
    REST endpoints share one PipeClient (serialized via its asyncio.Lock).
    """
    await ws.accept()

    if not pipe.connected:
        await ws.send_text(json.dumps({
            "type": "disconnected",
            "reason": "Pipe not connected",
        }))
        await ws.close()
        return

    sub_mgr = SubscriptionManager(pipe, ws)
    await ws.send_text(json.dumps({"type": "connected"}))

    try:
        while True:
            text = await ws.receive_text()
            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                continue

            msg_type = msg.get("type")

            handler = _HANDLERS.get(msg_type)
            if handler:
                await handler(pipe, ws, msg)
            elif msg_type == "subscribe":
                sub_mgr.subscribe(msg["paths"], msg.get("intervalMs", 1000))
            elif msg_type == "unsubscribe":
                sub_mgr.unsubscribe(msg["paths"])
            else:
                await _send_error(ws, "", f"Unknown message type: {msg_type}")

    except WebSocketDisconnect:
        log.info("WebSocket client disconnected")
    except Exception as e:
        log.error("WebSocket error: %s", e)
        try:
            await ws.send_text(json.dumps({
                "type": "disconnected",
                "reason": str(e),
            }))
        except Exception:
            pass
    finally:
        sub_mgr.cancel_all()
