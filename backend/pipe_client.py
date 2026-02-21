from __future__ import annotations

import asyncio
import logging

log = logging.getLogger(__name__)


class PipeClient:
    """Async client for the usdr_debug_pipe Unix socket.

    The pipe protocol is newline-terminated text:
      Send:  COMMAND,arg1,arg2\n
      Recv:  OK,data   or   FAIL,errno
    Values are 16-char zero-padded hex (64-bit).
    The socket is sequential — one command at a time.
    """

    def __init__(self) -> None:
        self._reader: asyncio.StreamReader | None = None
        self._writer: asyncio.StreamWriter | None = None
        self._lock = asyncio.Lock()
        self._path: str = ""

    @property
    def connected(self) -> bool:
        return self._writer is not None and not self._writer.is_closing()

    async def connect(self, path: str) -> None:
        self._path = path
        self._reader, self._writer = await asyncio.open_unix_connection(path)
        log.info("Connected to pipe: %s", path)

    async def close(self) -> None:
        if self._writer is not None:
            self._writer.close()
            try:
                await self._writer.wait_closed()
            except Exception:
                pass
            self._writer = None
            self._reader = None

    async def reconnect(self) -> None:
        await self.close()
        await self.connect(self._path)

    async def transfer(self, cmd: str, maxbuf: int = 1024) -> str:
        """Send a command and read the response.

        Uses a lock to ensure only one command is in flight at a time.
        The pipe sends the full response in one write, so a single read
        with a sufficient buffer captures it.  We add a timeout to avoid
        hanging if the pipe stalls.
        """
        async with self._lock:
            if self._writer is None or self._reader is None:
                raise ConnectionError("Not connected to pipe")
            self._writer.write(cmd.encode("utf-8"))
            await self._writer.drain()
            data = await asyncio.wait_for(self._reader.read(maxbuf), timeout=5.0)
            if not data:
                raise ConnectionError("Pipe closed")
            return data.decode("utf-8").rstrip("\n")

    async def ls(self, pattern: str = "*") -> list[str]:
        """List objects matching pattern.

        Response format: OK,count,path1,path2,...
        """
        resp = await self.transfer(f"LS,{pattern}\n", 128 * 1024)
        parts = resp.split(",")
        if parts[0] != "OK":
            errno = int(parts[1]) if len(parts) > 1 else -1
            raise RuntimeError(f"LS failed: errno={errno}")
        count = int(parts[1])
        paths = [p.strip() for p in parts[2: 2 + count] if p.strip()]
        return paths

    async def get(self, path: str) -> tuple[bool, int]:
        """Read a 64-bit value.

        Returns (ok, value). On failure value is the errno (negative int).
        OK response:   "OK,00000000000020f0"
        FAIL response: "FAIL,-22"
        """
        resp = await self.transfer(f"GETU64,{path}\n")
        parts = resp.split(",", 1)
        status = parts[0].strip()
        raw = parts[1].strip() if len(parts) > 1 else "0"
        if status == "OK":
            return True, int(raw, 16)
        return False, int(raw)

    async def set(self, path: str, value: int) -> tuple[bool, int]:
        """Write a 64-bit value.

        Returns (ok, readback). On failure readback is the errno (negative int).
        """
        resp = await self.transfer(f"SETU64,{path},{value:016x}\n")
        parts = resp.split(",", 1)
        status = parts[0].strip()
        raw = parts[1].strip() if len(parts) > 1 else "0"
        if status == "OK":
            return True, int(raw, 16)
        return False, int(raw)

    async def setget(self, path: str, value: int) -> tuple[bool, int]:
        """Write then read back.

        Returns (ok, readback_value).
        """
        ok_set, errno = await self.set(path, value)
        if not ok_set:
            return False, errno
        return await self.get(path)
