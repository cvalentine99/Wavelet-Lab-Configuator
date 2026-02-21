// ─── RegisterEditor — uSDR Web Control Panel ────────────────────────────────
// Signal Lab Design System | Main register editing interface
// Toolbar (Save/Load INI) | Page tabs | Register table with field controls
//
// Features:
//   - LS-based multi-instance discovery: scans /debug/hw/<chip>/* to find all instances
//   - Per-register error badges: ENOENT / EIO shown on each row after failed read
//   - INI import via POST /api/ini/import with 10ms write delay

import { useCallback, useEffect } from "react";
import { useAppStore, fetchSchema, postIniImport, type RegisterError } from "@/store/useAppStore";
import { RegisterRow } from "@/components/register/RegisterRow";
import { useWebSocket } from "@/hooks/useWebSocket";
import {
  packReadValue,
  packWriteValue,
  unpackResponseData,
  generateIniContent,
  sleep,
} from "@/lib/bitfield";
import type { DeviceInfo } from "@/types";
import {
  Save,
  Upload,
  RefreshCw,
  ChevronRight,
  Database,
  AlertCircle,
  Loader2,
  Search,
} from "lucide-react";
import { toast } from "sonner";

// ─── Derive chip name from busPath ────────────────────────────────────────────
// "/debug/hw/lms7002m/0/reg" → "lms7002m"

function chipNameFromPath(busPath: string): string {
  return busPath.split("/")[3] ?? "unknown";
}

// ─── Build a DeviceInfo stub for a discovered instance ───────────────────────
// When LS returns "/debug/hw/lms7002m/1/reg", create a DeviceInfo based on the
// existing instance 0 but with updated id, busPath, and desc.

function buildDiscoveredDevice(
  baseDev: DeviceInfo,
  newPath: string
): DeviceInfo {
  // Extract instance index from path: /debug/hw/lms7002m/1/reg → "1"
  const parts = newPath.split("/");
  const instanceIdx = parts[4] ?? "?";
  return {
    ...baseDev,
    id: `${chipNameFromPath(newPath)}_${instanceIdx}`,
    busPath: newPath,
    desc: `${baseDev.desc} (inst ${instanceIdx})`,
  };
}

export function RegisterEditor() {
  const {
    selectedDeviceId,
    devices,
    schemas,
    selectedPageIndex,
    setSelectedPageIndex,
    registerValues,
    setRegisterValue,
    setRegisterError,
    setSchema,
    setIgnoreUpdates,
    addDevice,
    wsConnected,
  } = useAppStore();

  const { sendSetGet, sendSet, sendLs } = useWebSocket();

  const device = devices.find((d) => d.id === selectedDeviceId);
  const schema = selectedDeviceId ? schemas[selectedDeviceId] : null;

  // Lazy-load schema when device selected but schema missing
  useEffect(() => {
    if (selectedDeviceId && !schema) {
      fetchSchema(selectedDeviceId)
        .then((s) => setSchema(selectedDeviceId, s))
        .catch((err) => toast.error(`Schema load failed: ${err}`));
    }
  }, [selectedDeviceId, schema, setSchema]);

  if (!device) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center text-slate-400">
          <Database className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <div className="text-sm font-medium">No device selected</div>
          <div className="text-xs mt-1">
            Select a device from the sidebar to view its registers
          </div>
        </div>
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center text-slate-400">
          <Loader2 className="w-8 h-8 mx-auto mb-3 opacity-60 animate-spin" />
          <div className="text-sm font-medium">Loading schema…</div>
          <div className="font-mono-data text-xs mt-1">{device.busPath}</div>
        </div>
      </div>
    );
  }

  const currentPage = schema.pages[selectedPageIndex];

  // ─── Refresh all registers on current page ────────────────────────────────

  const handleRefreshPage = useCallback(async () => {
    if (!wsConnected) {
      toast.error("Not connected to backend");
      return;
    }

    setIgnoreUpdates(true);
    let successCount = 0;
    let errorCount = 0;

    try {
      for (const reg of currentPage.registers) {
        try {
          const readHex = packReadValue(device, reg.addrLow);
          const response = await sendSetGet(device.busPath, readHex);
          const data = unpackResponseData(response, device.dataWidth);
          setRegisterValue(device.id, reg.addrLow, data);
          // Clear any previous error
          setRegisterError(device.id, reg.addrLow, null);
          successCount++;
        } catch (err) {
          errorCount++;
          // Parse errno from error message: "ENOENT (errno -2)"
          const errStr = String(err);
          const errnoMatch = errStr.match(/errno\s+(-?\d+)/);
          const msgMatch = errStr.match(/^([A-Z_]+)/);
          const errno = errnoMatch ? parseInt(errnoMatch[1]) : -1;
          const message = msgMatch ? msgMatch[1] : errStr.slice(0, 20);
          setRegisterError(device.id, reg.addrLow, {
            errno,
            message,
            timestamp: Date.now(),
          });
        }
      }

      if (errorCount === 0) {
        toast.success(`Refreshed ${currentPage.name} — ${successCount} registers`);
      } else {
        toast.warning(`Refreshed ${successCount} OK, ${errorCount} errors (see badges)`);
      }
    } finally {
      setIgnoreUpdates(false);
    }
  }, [
    wsConnected,
    currentPage,
    device,
    sendSetGet,
    setRegisterValue,
    setRegisterError,
    setIgnoreUpdates,
  ]);

  // ─── Multi-instance LS discovery ─────────────────────────────────────────
  // Sends: {"type":"ls","pattern":"/debug/hw/lms7002m/*"}
  // Receives: {"type":"ls","paths":["/debug/hw/lms7002m/0/reg","/debug/hw/lms7002m/1/reg",...]}
  // For each path not already in device list, creates a new DeviceInfo and adds it.

  const handleDiscoverInstances = useCallback(async () => {
    if (!wsConnected) {
      toast.error("Not connected");
      return;
    }
    const chipName = chipNameFromPath(device.busPath);
    const pattern = `/debug/hw/${chipName}/*`;

    try {
      toast.info(`Scanning ${pattern}…`);
      const paths = await sendLs(pattern);

      // Filter to only "reg" paths (skip "cal", "dump" etc.)
      const regPaths = paths.filter((p) => p.endsWith("/reg"));

      let newCount = 0;
      for (const path of regPaths) {
        const parts = path.split("/");
        const instanceIdx = parts[4] ?? "0";
        const newId = `${chipName}_${instanceIdx}`;

        if (!devices.find((d) => d.id === newId)) {
          const newDev = buildDiscoveredDevice(device, path);
          addDevice(newDev);
          newCount++;
          // Try to load schema for new instance (same chip type → same schema)
          fetchSchema(newId)
            .then((s) => setSchema(newId, s))
            .catch(() => {
              // Fallback: copy schema from current device
              if (schema) {
                setSchema(newId, {
                  ...schema,
                  device: newDev,
                });
              }
            });
        }
      }

      if (newCount > 0) {
        toast.success(`Discovered ${newCount} new instance${newCount > 1 ? "s" : ""} of ${chipName.toUpperCase()}`);
      } else {
        toast.info(`No new instances found (${regPaths.length} path${regPaths.length !== 1 ? "s" : ""} total)`);
      }
    } catch (err) {
      toast.error(`Discovery failed: ${err}`);
    }
  }, [wsConnected, device, devices, schema, sendLs, addDevice, setSchema]);

  // ─── Export INI ──────────────────────────────────────────────────────────

  const handleExportIni = useCallback(() => {
    const deviceRegs = registerValues[device.id] || {};
    const content = generateIniContent(device.id, deviceRegs);
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${device.id}_registers.ini`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${device.id}_registers.ini`);
  }, [device, registerValues]);

  // ─── Import INI ──────────────────────────────────────────────────────────

  const handleImportIni = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".ini,.txt";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      let parsed: Record<string, number>;

      if (wsConnected) {
        try {
          toast.info("Parsing INI via backend…");
          parsed = await postIniImport(file);
        } catch (err) {
          toast.error(`INI parse failed: ${err}`);
          return;
        }
      } else {
        try {
          const text = await file.text();
          parsed = parseIniClientSide(text);
        } catch (err) {
          toast.error(`INI parse failed: ${err}`);
          return;
        }
      }

      const count = Object.keys(parsed).length;
      if (count === 0) {
        toast.error("No registers found in INI file");
        return;
      }

      toast.info(`Importing ${count} registers (10ms delay between writes)…`);

      setIgnoreUpdates(true);
      let written = 0;
      let errors = 0;

      try {
        for (const [addrStr, value] of Object.entries(parsed)) {
          const addr = addrStr.startsWith("0x") || addrStr.startsWith("0X")
            ? parseInt(addrStr, 16)
            : parseInt(addrStr, 10);

          setRegisterValue(device.id, addr, value);

          if (wsConnected) {
            try {
              const hexValue = packWriteValue(device, addr, value);
              await sendSet(device.busPath, hexValue);
              setRegisterError(device.id, addr, null);
              written++;
            } catch (err) {
              errors++;
              const errStr = String(err);
              const errnoMatch = errStr.match(/errno\s+(-?\d+)/);
              const msgMatch = errStr.match(/^([A-Z_]+)/);
              setRegisterError(device.id, addr, {
                errno: errnoMatch ? parseInt(errnoMatch[1]) : -1,
                message: msgMatch ? msgMatch[1] : "ERR",
                timestamp: Date.now(),
              });
            }
            await sleep(10);
          }
        }

        if (errors === 0) {
          toast.success(`Imported ${count} registers${wsConnected ? ` (${written} written)` : " (offline)"}`);
        } else {
          toast.warning(`Imported ${count} registers, ${errors} write errors (see badges)`);
        }
      } catch (err) {
        toast.error(`Import failed: ${err}`);
      } finally {
        setIgnoreUpdates(false);
      }
    };
    input.click();
  }, [device, wsConnected, setRegisterValue, setRegisterError, setIgnoreUpdates, sendSet]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/60 bg-white/60 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 mr-2">
          <span className="text-sm font-semibold text-slate-800">
            {device.name}
          </span>
          <span className="text-xs text-slate-400">{device.desc}</span>
          <span className="font-mono-data text-xs text-slate-400">
            {device.addrWidth}b addr / {device.dataWidth}b data
          </span>
        </div>

        <div className="flex-1" />

        {!wsConnected && (
          <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            <AlertCircle className="w-3 h-3" />
            <span>Demo mode — not connected</span>
          </div>
        )}

        {wsConnected && (
          <button
            onClick={handleDiscoverInstances}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-violet-50 hover:border-violet-300 text-slate-600 hover:text-violet-700 transition-colors"
            title={`Scan /debug/hw/${chipNameFromPath(device.busPath)}/* for all instances`}
          >
            <Search className="w-3.5 h-3.5" />
            Discover
          </button>
        )}

        <button
          onClick={handleRefreshPage}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-sky-50 hover:border-sky-300 text-slate-600 hover:text-sky-700 transition-colors"
          title="Read all registers on this page"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>

        <button
          onClick={handleExportIni}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-sky-50 hover:border-sky-300 text-slate-600 hover:text-sky-700 transition-colors"
          title="Export registers to INI file"
        >
          <Save className="w-3.5 h-3.5" />
          Save INI
        </button>

        <button
          onClick={handleImportIni}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-sky-50 hover:border-sky-300 text-slate-600 hover:text-sky-700 transition-colors"
          title="Import registers from INI file"
        >
          <Upload className="w-3.5 h-3.5" />
          Load INI
        </button>
      </div>

      {/* Page tabs */}
      <div className="flex items-center gap-0 px-4 border-b border-border/60 bg-white/40 shrink-0 overflow-x-auto">
        {schema.pages.map((page, idx) => (
          <button
            key={page.name}
            onClick={() => setSelectedPageIndex(idx)}
            className="px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors relative"
            style={{
              color:
                selectedPageIndex === idx
                  ? "oklch(0.54 0.19 240)"
                  : "oklch(0.52 0.03 230)",
              borderBottom:
                selectedPageIndex === idx
                  ? "2px solid oklch(0.54 0.19 240)"
                  : "2px solid transparent",
            }}
          >
            {page.name}
            <span
              className="ml-1.5 text-xs rounded-full px-1.5 py-0.5"
              style={{
                background:
                  selectedPageIndex === idx
                    ? "oklch(0.90 0.025 220)"
                    : "oklch(0.94 0.008 220)",
                color:
                  selectedPageIndex === idx
                    ? "oklch(0.54 0.19 240)"
                    : "oklch(0.52 0.03 230)",
              }}
            >
              {page.registers.length}
            </span>
          </button>
        ))}
      </div>

      {/* Register table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50/90 backdrop-blur-sm border-b border-border/60">
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap w-24">
                Address
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap w-36">
                Register
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap w-28">
                Value
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Fields
              </th>
            </tr>
          </thead>
          <tbody>
            {currentPage.registers.map((reg) => (
              <RegisterRow
                key={reg.addrLow}
                register={reg}
                device={device}
              />
            ))}
          </tbody>
        </table>

        {currentPage.registers.length === 0 && (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <div className="text-center">
              <Database className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <div className="text-sm">No registers on this page</div>
            </div>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="px-4 py-1.5 border-t border-border/60 bg-white/40 text-xs text-slate-400 flex items-center gap-4 shrink-0">
        <span>
          <ChevronRight className="w-3 h-3 inline mr-0.5" />
          {schema.pages[selectedPageIndex].name} page
        </span>
        <span>{currentPage.registers.length} registers</span>
        <span>
          {currentPage.registers.reduce((sum, r) => sum + r.fields.length, 0)} fields
        </span>
        <span className="font-mono-data">{device.busPath}</span>
      </div>
    </div>
  );
}

// ─── Client-side INI parser (offline fallback) ────────────────────────────────

function parseIniClientSide(text: string): Record<string, number> {
  const result: Record<string, number> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(";") || trimmed.startsWith("[")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    const numVal = val.startsWith("0x") || val.startsWith("0X")
      ? parseInt(val, 16)
      : parseInt(val, 10);
    if (!isNaN(numVal)) result[key] = numVal;
  }
  return result;
}
