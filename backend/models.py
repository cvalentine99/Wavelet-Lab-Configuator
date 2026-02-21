from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


# ── Device Discovery ────────────────────────────────────────────────

class DeviceInfo(BaseModel):
    id: str
    name: str
    desc: str
    busType: Literal["spi", "i2c", "virtual"]
    busPath: str
    addrWidth: int
    dataWidth: int
    wrMask: int
    rdMask: int


# ── Register Schema ─────────────────────────────────────────────────

class FieldOption(BaseModel):
    value: int
    label: str


class Field(BaseModel):
    name: str
    desc: str | None = None
    bitsHigh: int
    bitsLow: int
    bitsList: list[int]
    mask: int
    maxValue: int
    options: list[FieldOption] | None = None
    isNonContiguous: bool


class RegisterWrite(BaseModel):
    """A single register write (addr + value) for page setup sequences."""
    addr: int
    value: int


class Register(BaseModel):
    addr: int
    addrLow: int
    name: str
    desc: str | None = None
    unitCount: int
    bigEndian: bool
    fields: list[Field]


class Page(BaseModel):
    name: str
    registers: list[Register]
    pageSetup: list[RegisterWrite] | None = None


class RegisterSchema(BaseModel):
    device: DeviceInfo
    pages: list[Page]
    enums: dict[str, dict[int, str]]


# ── INI ─────────────────────────────────────────────────────────────

class IniExportRequest(BaseModel):
    deviceId: str
    registers: dict[str, int]  # hex addr string → value


class IniImportResponse(BaseModel):
    registers: dict[str, int]  # hex addr string → value
