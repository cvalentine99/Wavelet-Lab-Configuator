// ─── Bitfield Logic — uSDR Web Control Panel ────────────────────────────────
// Signal Lab Design System
// Critical register ↔ field conversion code

import type { Field, Register, DeviceInfo } from "@/types";

// ─── Field Extraction ────────────────────────────────────────────────────────

/**
 * Extract a field's value from a combined register value.
 *
 * For contiguous fields: shift right by bitsLow, mask to numBits.
 * For non-contiguous fields: extract each bit by position.
 *
 * @example
 *   extractField({ bitsList: [15,14,13], mask: 0xe000 }, 0xA000)
 *   // bits 15:13 = 0b101 = 5
 */
export function extractField(field: Field, combinedValue: number): number {
  if (field.isNonContiguous) {
    // Extract each bit individually and pack into result
    let result = 0;
    for (let i = 0; i < field.bitsList.length; i++) {
      const bitPos = field.bitsList[i];
      const bit = (combinedValue >> bitPos) & 1;
      result |= bit << (field.bitsList.length - 1 - i);
    }
    return result;
  } else {
    // Contiguous: mask and shift
    return (combinedValue & field.mask) >> field.bitsLow;
  }
}

/**
 * Insert a field's value into a combined register value.
 * Returns the new combined value with the field bits updated.
 *
 * @example
 *   insertField({ bitsList: [15,14,13], mask: 0xe000, bitsLow: 13 }, 0x0000, 5)
 *   // returns 0xA000
 */
export function insertField(
  field: Field,
  combinedValue: number,
  fieldValue: number
): number {
  if (field.isNonContiguous) {
    // Clear all field bits, then set each one individually
    let result = combinedValue;
    for (let i = 0; i < field.bitsList.length; i++) {
      const bitPos = field.bitsList[i];
      // Clear the bit
      result &= ~(1 << bitPos);
      // Set the bit from fieldValue (MSB first in bitsList)
      const bit = (fieldValue >> (field.bitsList.length - 1 - i)) & 1;
      result |= bit << bitPos;
    }
    return result;
  } else {
    // Contiguous: clear field bits, then OR in new value
    const cleared = combinedValue & ~field.mask;
    return cleared | ((fieldValue << field.bitsLow) & field.mask);
  }
}

// ─── Multi-Register Unit Handling ────────────────────────────────────────────

/**
 * Combine multiple data-width units into a single combined value.
 *
 * For big-endian (addr > addrLow): first unit is most significant.
 * For little-endian (addr < addrLow): first unit is least significant.
 *
 * @example
 *   combineUnits([0xAB, 0xCD], 8, true)
 *   // big-endian: 0xABCD
 *
 *   combineUnits([0xCD, 0xAB], 8, false)
 *   // little-endian: 0xABCD
 */
export function combineUnits(
  rawValues: number[],
  dataWidth: number,
  bigEndian: boolean
): number {
  if (rawValues.length === 1) return rawValues[0];

  let combined = 0;
  if (bigEndian) {
    for (let i = 0; i < rawValues.length; i++) {
      combined = (combined << dataWidth) | rawValues[i];
    }
  } else {
    for (let i = rawValues.length - 1; i >= 0; i--) {
      combined = (combined << dataWidth) | rawValues[i];
    }
  }
  return combined >>> 0; // ensure unsigned 32-bit
}

/**
 * Split a combined value back into individual data-width units.
 *
 * @example
 *   splitUnits(0xABCD, 8, 2, true)
 *   // big-endian: [0xAB, 0xCD]
 */
export function splitUnits(
  combinedValue: number,
  dataWidth: number,
  unitCount: number,
  bigEndian: boolean
): number[] {
  if (unitCount === 1) return [combinedValue];

  const mask = (1 << dataWidth) - 1;
  const units: number[] = [];

  for (let i = 0; i < unitCount; i++) {
    units.push((combinedValue >> (i * dataWidth)) & mask);
  }

  if (bigEndian) {
    units.reverse();
  }

  return units;
}

// ─── Register R/W Protocol ───────────────────────────────────────────────────

/**
 * Pack a register write into a 64-bit hex string for the debug pipe.
 *
 * Format: [wr_mask bits][address (addr_width)][data (data_width)]
 *
 * For LMS7002M (addr_width=16, data_width=16, wr_mask=0x80000000):
 *   WRITE 0x0082 with 0x00AB:
 *   packed = (0x0082 << 16) | 0x00AB = 0x008200AB
 *   packed |= 0x80000000 = 0x808200AB
 *   → "00000000808200ab"
 *
 * Uses BigInt to avoid IEEE 754 precision loss and signed 32-bit coercion
 * that would corrupt values when wrMask or address bits exceed 31 bits.
 */
export function packWriteValue(
  device: DeviceInfo,
  addr: number,
  data: number
): string {
  const addrMask = (1n << BigInt(device.addrWidth)) - 1n;
  const dataMask = (1n << BigInt(device.dataWidth)) - 1n;

  const packed =
    ((BigInt(addr) & addrMask) << BigInt(device.dataWidth))
    | (BigInt(data) & dataMask)
    | BigInt(device.wrMask >>> 0); // >>> 0 converts signed int to unsigned before BigInt

  return packed.toString(16).padStart(16, "0");
}

/**
 * Pack a register read request into a 64-bit hex string.
 *
 * For LMS7002M:
 *   READ 0x0082:
 *   packed = (0x0082 << 16) | 0xFFFF = 0x0082FFFF
 *   packed &= ~0x80000000 = 0x0082FFFF (rd_mask clears wr bit)
 *   → "000000000082ffff"
 *
 * Uses BigInt to avoid IEEE 754 precision loss and signed 32-bit coercion.
 * rdMask=0 is treated as "no read mask needed" (confirmed by backend).
 */
export function packReadValue(device: DeviceInfo, addr: number): string {
  const addrMask = (1n << BigInt(device.addrWidth)) - 1n;
  const dataMask = (1n << BigInt(device.dataWidth)) - 1n;
  const wrMaskBig = BigInt(device.wrMask >>> 0);
  const rdMaskBig = BigInt(device.rdMask >>> 0);

  let packed =
    ((BigInt(addr) & addrMask) << BigInt(device.dataWidth))
    | dataMask;

  // Clear write bit, optionally set read bit
  packed = packed & ~wrMaskBig;
  if (rdMaskBig !== 0n) {
    packed = packed | rdMaskBig;
  }

  return packed.toString(16).padStart(16, "0");
}

/**
 * Extract the data portion from a 64-bit response value.
 *
 * @param hexValue  16-char hex string from server
 * @param dataWidth  bits per data unit
 */
export function unpackResponseData(
  hexValue: string,
  dataWidth: number
): number {
  const lo = parseInt(hexValue.slice(8), 16);
  const dataMask = (1 << dataWidth) - 1;
  return lo & dataMask;
}

// ─── Hex Formatting ──────────────────────────────────────────────────────────

export function toHex(value: number, width = 4): string {
  return "0x" + value.toString(16).toUpperCase().padStart(width, "0");
}

export function toHexBare(value: number, width = 4): string {
  return value.toString(16).toUpperCase().padStart(width, "0");
}

export function formatRegisterHex(value: number, dataWidth: number): string {
  const hexChars = Math.ceil(dataWidth / 4);
  return "0x" + value.toString(16).toUpperCase().padStart(hexChars, "0");
}

// ─── INI File Handling ───────────────────────────────────────────────────────

export function generateIniContent(
  deviceId: string,
  registers: Record<number, number>
): string {
  const lines = [`[${deviceId}_registers]`];
  for (const [addr, value] of Object.entries(registers)) {
    lines.push(`${toHex(Number(addr))}=${toHex(value)}`);
  }
  return lines.join("\n") + "\n";
}

export function parseIniContent(
  content: string
): Record<number, number> | null {
  const result: Record<number, number> = {};
  const lines = content.split("\n");

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("[") || trimmed.startsWith(";")) {
      continue;
    }
    const match = trimmed.match(/^(0x[0-9a-fA-F]+)\s*=\s*(0x[0-9a-fA-F]+)$/);
    if (match) {
      const addr = parseInt(match[1], 16);
      const value = parseInt(match[2], 16);
      result[addr] = value;
    }
  }

  return Object.keys(result).length > 0 ? result : null;
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Value Parsing ───────────────────────────────────────────────────────────

/**
 * Parse a user-entered value string to a number.
 * Supports: integer, hex (0x...), scientific notation (900e6)
 */
export function parseInputValue(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Hex
  if (trimmed.startsWith("0x") || trimmed.startsWith("0X")) {
    const val = parseInt(trimmed, 16);
    return isNaN(val) ? null : val;
  }

  // Scientific notation / float → convert to int
  const val = parseFloat(trimmed);
  if (isNaN(val)) return null;
  return Math.round(val);
}

export function numberToHexString(value: number): string {
  return "0x" + value.toString(16).padStart(16, "0");
}
