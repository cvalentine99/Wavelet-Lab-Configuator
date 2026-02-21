// ─── FieldControl — uSDR Web Control Panel ──────────────────────────────────
// Signal Lab Design System | Register field controls
// FieldDropdown (enum), FieldCheckbox (single bit), FieldSpinbox (numeric)
//
// CRITICAL: executePageSetup() is called before EVERY field write.
// MAC register (0x0020) on LMS7002M is NOT persistent — any other client
// (CLI, calibration, sensor polling) can change MAC between operations.
// Channel A=0x0001, B=0x0002, Both=0x0003 (runtime override from toolbar).

import { useAppStore } from "@/store/useAppStore";
import type { Field, DeviceInfo, Page } from "@/types";
import { extractField, insertField, packWriteValue } from "@/lib/bitfield";
import { useWebSocket } from "@/hooks/useWebSocket";

interface FieldControlProps {
  field: Field;
  device: DeviceInfo;
  addr: number;
  page: Page;
}

// ─── Channel value map ────────────────────────────────────────────────────────

const CHANNEL_VALUE: Record<string, number> = {
  A: 0x0001,
  B: 0x0002,
  Both: 0x0003,
};

// ─── Execute pageSetup with channel override ──────────────────────────────────
// Packing formula (confirmed backend commit 7a1ec18):
//   packed = ((addr << dataWidth) | value) | wrMask
// The channelSelect store value overrides the YAML default for MAC-gated pages.

async function executePageSetup(
  page: Page,
  device: DeviceInfo,
  channelSelect: string,
  sendSet: (path: string, value: string) => Promise<void>
): Promise<void> {
  if (!page.pageSetup?.length) return;
  for (const entry of page.pageSetup) {
    // Override value if this is a channel-select register (addr 0x0020 for LMS7002M)
    const isChannelReg = entry.addr === 0x0020;
    const value = isChannelReg
      ? (CHANNEL_VALUE[channelSelect] ?? entry.value)
      : entry.value;
    const packed =
      (((entry.addr << device.dataWidth) | value) | device.wrMask) >>> 0;
    const hexStr = packed.toString(16).padStart(16, "0");
    await sendSet(device.busPath, hexStr);
  }
}

export function FieldControl({ field, device, addr, page }: FieldControlProps) {
  const { getRegisterValue, setRegisterValue, ignoreUpdates, wsConnected, channelSelect } =
    useAppStore();
  const { sendSet } = useWebSocket();

  const combinedValue = getRegisterValue(device.id, addr);
  const fieldValue = extractField(field, combinedValue);

  const handleChange = (newFieldValue: number) => {
    if (ignoreUpdates) return;

    const newCombined = insertField(field, combinedValue, newFieldValue);
    setRegisterValue(device.id, addr, newCombined);

    if (wsConnected) {
      // Execute pageSetup (e.g. MAC pre-select) before every field write.
      // This guards against MAC being changed by other clients between operations.
      executePageSetup(page, device, channelSelect, sendSet)
        .then(() => {
          const hexValue = packWriteValue(device, addr, newCombined);
          return sendSet(device.busPath, hexValue);
        })
        .catch(console.error);
    }
  };

  // Determine control type
  const hasOptions = field.options && field.options.length > 0;
  const isSingleBit = field.maxValue === 1;

  if (hasOptions && field.options) {
    return (
      <FieldDropdown
        field={field}
        value={fieldValue}
        onChange={handleChange}
      />
    );
  }

  if (isSingleBit) {
    return (
      <FieldCheckbox
        field={field}
        value={fieldValue}
        onChange={handleChange}
      />
    );
  }

  return (
    <FieldSpinbox
      field={field}
      value={fieldValue}
      onChange={handleChange}
    />
  );
}

// ─── FieldDropdown ───────────────────────────────────────────────────────────

function FieldDropdown({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <label className="text-xs text-slate-400 text-right leading-none">
        {field.name}
        {field.isNonContiguous && (
          <span className="ml-1 text-amber-400" title="Non-contiguous bits">
            *
          </span>
        )}
      </label>
      <select
        className="field-select"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        title={field.desc}
      >
        {field.options!.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ─── FieldCheckbox ───────────────────────────────────────────────────────────

function FieldCheckbox({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-0.5 items-end">
      <label className="text-xs text-slate-400 leading-none">{field.name}</label>
      <div className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={value === 1}
          onChange={(e) => onChange(e.target.checked ? 1 : 0)}
          title={field.desc}
          className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
        />
        <span className="font-mono-data text-xs text-slate-500">
          {value}
        </span>
      </div>
    </div>
  );
}

// ─── FieldSpinbox ────────────────────────────────────────────────────────────

function FieldSpinbox({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <label className="text-xs text-slate-400 text-right leading-none">
        {field.name}
        {field.isNonContiguous && (
          <span className="ml-1 text-amber-400" title="Non-contiguous bits">
            *
          </span>
        )}
      </label>
      <input
        type="number"
        className="field-spinbox"
        value={value}
        min={0}
        max={field.maxValue}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10);
          if (!isNaN(v) && v >= 0 && v <= field.maxValue) {
            onChange(v);
          }
        }}
        title={`${field.desc || field.name} (0–${field.maxValue})`}
      />
    </div>
  );
}
