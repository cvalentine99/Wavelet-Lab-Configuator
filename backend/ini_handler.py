from __future__ import annotations

import configparser
import io


def export_ini(device_id: str, registers: dict[str, int]) -> str:
    """Generate an INI string from a register map.

    Section: {device_id}_registers
    Keys: hex addresses (0xHHHH)
    Values: hex values (0xHHHH)
    """
    cp = configparser.ConfigParser()
    section = f"{device_id}_registers"
    cp.add_section(section)

    # Sort by address for deterministic output
    for addr_hex in sorted(registers, key=lambda a: int(a, 16)):
        value = registers[addr_hex]
        cp.set(section, addr_hex, f"0x{value:04x}")

    buf = io.StringIO()
    cp.write(buf)
    return buf.getvalue()


def import_ini(ini_text: str) -> dict[str, int]:
    """Parse an INI file and return an address→value map.

    Handles hex addresses and hex/int values.
    """
    cp = configparser.ConfigParser()
    cp.read_string(ini_text)

    result: dict[str, int] = {}
    for section in cp.sections():
        for key in cp[section]:
            # ConfigParser lowercases keys, so we preserve the original format
            addr = key.strip()
            val_str = cp[section][key].strip()

            # Parse value — may be 0xHHHH or decimal
            if val_str.startswith("0x") or val_str.startswith("0X"):
                value = int(val_str, 16)
            else:
                value = int(val_str)

            result[addr] = value

    return result
