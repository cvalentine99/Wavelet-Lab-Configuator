// ─── FieldControl — uSDR Web Control Panel ──────────────────────────────────
// Signal Lab Design System | Register field controls
// FieldDropdown (enum), FieldCheckbox (single bit), FieldSpinbox (numeric)

import { useAppStore } from "@/store/useAppStore";
import type { Field } from "@/types";
import { extractField, insertField } from "@/lib/bitfield";
import { useWebSocket } from "@/hooks/useWebSocket";
import { packWriteValue } from "@/lib/bitfield";

interface FieldControlProps {
  field: Field;
  deviceId: string;
  addr: number;
  busPath: string;
  dataWidth: number;
  wrMask: number;
  rdMask: number;
  addrWidth: number;
}

export function FieldControl({
  field,
  deviceId,
  addr,
  busPath,
  dataWidth,
  wrMask,
  rdMask,
  addrWidth,
}: FieldControlProps) {
  const { getRegisterValue, setRegisterValue, ignoreUpdates, wsConnected } =
    useAppStore();
  const { sendSet } = useWebSocket();

  const combinedValue = getRegisterValue(deviceId, addr);
  const fieldValue = extractField(field, combinedValue);

  const handleChange = (newFieldValue: number) => {
    if (ignoreUpdates) return;

    const newCombined = insertField(field, combinedValue, newFieldValue);
    setRegisterValue(deviceId, addr, newCombined);

    if (wsConnected) {
      const device = {
        id: deviceId,
        name: "",
        desc: "",
        busType: "spi" as const,
        busPath,
        addrWidth,
        dataWidth,
        wrMask,
        rdMask,
      };
      const hexValue = packWriteValue(device, addr, newCombined);
      sendSet(busPath, hexValue).catch(console.error);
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
