// ─── RegisterRow — uSDR Web Control Panel ───────────────────────────────────
// Signal Lab Design System | One row per register in the editor table
// LCD hex display (dark bg, green text) | Field controls inline
// Error badge: shows ENOENT/EIO/errno when register read/write fails

import { useAppStore } from "@/store/useAppStore";
import type { Register, DeviceInfo } from "@/types";
import { formatRegisterHex, toHex } from "@/lib/bitfield";
import { FieldControl } from "./FieldControl";
import { AlertTriangle } from "lucide-react";

interface RegisterRowProps {
  register: Register;
  device: DeviceInfo;
}

export function RegisterRow({ register, device }: RegisterRowProps) {
  const { getRegisterValue, getRegisterError } = useAppStore();
  const combinedValue = getRegisterValue(device.id, register.addrLow);
  const regError = getRegisterError(device.id, register.addrLow);

  const hexChars = Math.ceil(device.dataWidth / 4);
  const hexValue = combinedValue
    .toString(16)
    .toUpperCase()
    .padStart(hexChars, "0");

  return (
    <tr
      className="reg-row"
      style={
        regError
          ? { background: "oklch(0.99 0.01 20)" }
          : undefined
      }
    >
      {/* Address */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <span className="font-mono-data text-xs text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
          {toHex(register.addrLow, Math.ceil(device.addrWidth / 4))}
        </span>
      </td>

      {/* Name + error badge */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <div className="flex items-start gap-1.5">
          <div>
            <div className="text-xs font-medium text-slate-700">
              {register.name}
            </div>
            {register.desc && (
              <div className="text-xs text-slate-400 mt-0.5">{register.desc}</div>
            )}
            {register.unitCount > 1 && (
              <div className="text-xs text-amber-500 mt-0.5">
                ×{register.unitCount} units
              </div>
            )}
          </div>
          {regError && (
            <div
              title={`errno ${regError.errno}: ${regError.message}`}
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-mono-data font-bold shrink-0 mt-0.5"
              style={{
                background: "oklch(0.97 0.03 20)",
                border: "1px solid oklch(0.85 0.08 20)",
                color: "oklch(0.52 0.18 20)",
              }}
            >
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              {regError.message}
            </div>
          )}
        </div>
      </td>

      {/* Raw value LCD display */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <span
          className="lcd-display"
          style={
            regError
              ? { color: "oklch(0.62 0.18 20)", borderColor: "oklch(0.82 0.08 20)" }
              : undefined
          }
        >
          {regError ? "????".padStart(hexChars, "?") : hexValue}
        </span>
      </td>

      {/* Field controls */}
      <td className="px-3 py-2 align-top">
        {regError ? (
          <div className="text-xs text-rose-400 italic">
            Register unavailable — {regError.message} (errno {regError.errno})
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            {register.fields.map((field) => (
              <FieldControl
                key={field.name}
                field={field}
                deviceId={device.id}
                addr={register.addrLow}
                busPath={device.busPath}
                dataWidth={device.dataWidth}
                wrMask={device.wrMask}
                rdMask={device.rdMask}
                addrWidth={device.addrWidth}
              />
            ))}
          </div>
        )}
      </td>
    </tr>
  );
}
