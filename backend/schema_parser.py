from __future__ import annotations

import ast
import logging
from functools import reduce
from pathlib import Path

import yaml

from .models import (
    DeviceInfo,
    Field,
    FieldOption,
    Page,
    Register,
    RegisterSchema,
    RegisterWrite,
)

log = logging.getLogger(__name__)

SKIP_CHIPS = {"si549"}  # broken YAML


def _parse_int(v: str | int) -> int:
    """Parse an int that may be hex string, binary string, or plain int."""
    if isinstance(v, int):
        return v
    s = str(v).strip()
    if s.startswith("0b") or s.startswith("0B"):
        return int(s, 2)
    if s.startswith("0x") or s.startswith("0X"):
        return int(s, 16)
    return int(s)


def _parse_opts(opts_dict: dict, max_value: int) -> list[FieldOption]:
    """Parse an opts dict from YAML into a list of FieldOption."""
    result: list[FieldOption] = []
    for k, v in opts_dict.items():
        val = _parse_int(k)
        result.append(FieldOption(value=val, label=str(v)))
    result.sort(key=lambda o: o.value)
    return result


def _parse_field(field_yaml: dict, data_width: int, unit_count: int) -> Field:
    """Parse a single field definition from YAML."""
    name = field_yaml["name"]
    desc = field_yaml.get("desc", name)
    bits_raw = str(field_yaml["bits"])

    bits_list: list[int] = []
    is_non_contiguous = False

    parts = bits_raw.split(",")
    if len(parts) > 1:
        # Non-contiguous bits: "21,3"
        bits_list = [int(b.strip()) for b in parts]
        is_non_contiguous = True
        bits_h = max(bits_list)
        bits_l = min(bits_list)
        mask = 0
        for b in bits_list:
            mask |= 1 << b
        max_value = reduce(lambda x, y: x | y, [1 << i for i in range(len(bits_list))])
    else:
        # Try colon range first, then dash
        range_parts = bits_raw.split(":")
        if len(range_parts) == 1:
            range_parts = bits_raw.split("-")

        if len(range_parts) == 2:
            bits_h = int(range_parts[0].strip())
            bits_l = int(range_parts[1].strip())
        else:
            bits_h = bits_l = int(range_parts[0].strip())

        # Build contiguous bits_list (high to low)
        bits_list = list(range(bits_h, bits_l - 1, -1))
        mask = reduce(lambda x, y: x | y, [1 << i for i in range(bits_l, bits_h + 1)])
        max_value = mask >> bits_l

    options = None
    if "opts" in field_yaml and field_yaml["opts"]:
        options = _parse_opts(field_yaml["opts"], max_value)

    bit_max = data_width * unit_count - 1
    if bits_h > bit_max:
        log.warning(
            "Field %s: bit %d exceeds register width %d, clamping",
            name, bits_h, bit_max,
        )

    return Field(
        name=name,
        desc=desc if desc != name else None,
        bitsHigh=bits_h,
        bitsLow=bits_l,
        bitsList=bits_list,
        mask=mask,
        maxValue=max_value,
        options=options,
        isNonContiguous=is_non_contiguous,
    )


def _parse_register(reg_yaml: dict, data_width: int) -> Register:
    """Parse a single register definition from YAML."""
    name = reg_yaml["name"]
    big_endian = False

    # Parse address — may be multi-register like '0x11:0x10'
    addrs = str(reg_yaml["addr"]).split(":")
    addr = addrs[0].strip()
    addr_val = ast.literal_eval(addr) if not isinstance(addr, int) else int(addr)

    if len(addrs) == 2:
        addr_l_str = addrs[1].strip()
        addr_l = ast.literal_eval(addr_l_str) if not isinstance(addr_l_str, int) else int(addr_l_str)
        # Determine endianness: if first addr < second, swap and mark big endian
        if addr_val < addr_l:
            addr_val, addr_l = addr_l, addr_val
            big_endian = True
    else:
        addr_l = addr_val

    unit_count = addr_val - addr_l + 1

    fields: list[Field] = []
    if "fields" not in reg_yaml or reg_yaml["fields"] is None:
        # Create a synthetic VALUE field spanning entire register
        total_bits = data_width * unit_count - 1
        fields.append(Field(
            name="VALUE",
            desc=name,
            bitsHigh=total_bits,
            bitsLow=0,
            bitsList=list(range(total_bits, -1, -1)),
            mask=(1 << (total_bits + 1)) - 1,
            maxValue=(1 << (total_bits + 1)) - 1,
            options=None,
            isNonContiguous=False,
        ))
    else:
        for f in reg_yaml["fields"]:
            fields.append(_parse_field(f, data_width, unit_count))

    # Sort fields descending by bitsLow (matching reference parser)
    fields.sort(key=lambda f: f.bitsLow, reverse=True)

    return Register(
        addr=addr_val,
        addrLow=addr_l,
        name=name,
        unitCount=unit_count,
        bigEndian=big_endian,
        fields=fields,
    )


# LMS7002M MAC register (0x0020) channel selection values.
# Pages with registers at addr >= 0x0100 are channel-specific and need
# MAC set before reading.  addr < 0x0100 are shared (no MAC needed).
_LMS7_MAC_ADDR = 0x0020
_LMS7_MAC_CHA = 0x0001
_LMS7_CHANNEL_SPECIFIC_MIN = 0x0100


def _lms7_page_setup(regs: list[Register]) -> list[RegisterWrite] | None:
    """Return MAC setup writes if any register on this page is channel-specific."""
    for r in regs:
        if r.addrLow >= _LMS7_CHANNEL_SPECIFIC_MIN:
            return [RegisterWrite(addr=_LMS7_MAC_ADDR, value=_LMS7_MAC_CHA)]
    return None


def _parse_page(page_yaml: dict, data_width: int, chip_name: str = "") -> Page:
    """Parse a single page from YAML."""
    regs = [_parse_register(r, data_width) for r in page_yaml["regs"]]

    page_setup = None
    if chip_name.lower() == "lms7002m":
        page_setup = _lms7_page_setup(regs)

    return Page(name=page_yaml["name"], registers=regs, pageSetup=page_setup)


def parse_schema_file(filepath: str | Path) -> RegisterSchema | None:
    """Parse a YAML register schema file into a RegisterSchema."""
    filepath = Path(filepath)
    chip_name = filepath.stem

    if chip_name.lower() in SKIP_CHIPS:
        log.info("Skipping %s (known broken)", chip_name)
        return None

    try:
        with open(filepath, "r") as f:
            docs = yaml.safe_load_all(f)
            doc = next(docs)
    except Exception as e:
        log.error("Failed to parse %s: %s", filepath, e)
        return None

    if doc is None:
        return None

    name = doc["name"]
    desc = doc.get("desc", name)
    addr_width = int(doc["addr_width"])
    data_width = int(doc["data_width"])

    bus_type = "virtual"
    bus_path = ""
    wr_mask = 0
    rd_mask = 0
    if "bus" in doc:
        bus = doc["bus"]
        bus_type = str(bus.get("type", "virtual")).lower()
        bus_path = bus.get("usdr_path", "")
        wr_mask = _parse_int(bus.get("wr_mask", 0))
        rd_mask = _parse_int(bus.get("rd_mask", 0))

    device = DeviceInfo(
        id=chip_name.lower(),
        name=name,
        desc=desc,
        busType=bus_type,
        busPath=bus_path,
        addrWidth=addr_width,
        dataWidth=data_width,
        wrMask=wr_mask,
        rdMask=rd_mask,
    )

    pages = [_parse_page(p, data_width, name) for p in doc.get("pages", [])]

    # Parse top-level enums (x- prefixed keys)
    enums: dict[str, dict[int, str]] = {}
    for key in doc:
        if key.startswith("x-"):
            enum_name = key[2:]
            enum_dict: dict[int, str] = {}
            for k, v in doc[key].items():
                enum_dict[_parse_int(k)] = str(v)
            enums[enum_name] = enum_dict

    return RegisterSchema(device=device, pages=pages, enums=enums)


def load_all_schemas(schema_dir: str) -> dict[str, RegisterSchema]:
    """Load all YAML schemas from the given directory tree.

    Returns a dict keyed by chip name (lowercase).
    """
    schemas: dict[str, RegisterSchema] = {}
    base = Path(schema_dir)

    if not base.exists():
        log.warning("Schema directory does not exist: %s", schema_dir)
        return schemas

    for chip_dir in sorted(base.iterdir()):
        if not chip_dir.is_dir():
            continue
        for yaml_file in chip_dir.glob("*.yaml"):
            schema = parse_schema_file(yaml_file)
            if schema is not None:
                schemas[schema.device.id] = schema
                log.info(
                    "Loaded schema: %s (%d pages)",
                    schema.device.name,
                    len(schema.pages),
                )

    return schemas
