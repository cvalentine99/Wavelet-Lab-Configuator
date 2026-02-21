// ─── RegisterRow — uSDR Web Control Panel ───────────────────────────────────
// Signal Lab Design System | One row per register in the editor table
// LCD hex display (dark bg, green text) | Field controls inline

import { useAppStore } from "@/store/useAppStore";
import type { Register, DeviceInfo } from "@/types";
import { formatRegisterHex, toHex } from "@/lib/bitfield";
import { FieldControl } from "./FieldControl";

interface RegisterRowProps {
  register: Register;
  device: DeviceInfo;
}

export function RegisterRow({ register, device }: RegisterRowProps) {
  const { getRegisterValue } = useAppStore();
  const combinedValue = getRegisterValue(device.id, register.addrLow);

  const hexChars = Math.ceil(device.dataWidth / 4);
  const hexValue = combinedValue
    .toString(16)
    .toUpperCase()
    .padStart(hexChars, "0");

  return (
    <tr className="reg-row">
      {/* Address */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <span className="font-mono-data text-xs text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
          {toHex(register.addrLow, Math.ceil(device.addrWidth / 4))}
        </span>
      </td>

      {/* Name */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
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
      </td>

      {/* Raw value LCD display */}
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <span className="lcd-display">{hexValue}</span>
      </td>

      {/* Field controls */}
      <td className="px-3 py-2 align-top">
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
      </td>
    </tr>
  );
}
