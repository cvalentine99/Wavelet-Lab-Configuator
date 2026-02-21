// ─── RegisterEditor — uSDR Web Control Panel ────────────────────────────────
// Signal Lab Design System | Main register editing interface
// Toolbar (Save/Load INI) | Page tabs | Register table with field controls
//
// Features:
//   - Register search/filter: filter by name, address, or field name
//   - LS-based multi-instance discovery: scans /debug/hw/<chip>/* for all instances
//   - Per-register error badges: ENOENT / EIO shown on each row after failed read
//   - INI import via POST /api/ini/import with 10ms write delay
//   - Error persistence: registerErrors survive page reload via localStorage

import { useCallback, useEffect, useState, useMemo } from "react";
import { useAppStore, fetchSchema, postIniImport } from "@/store/useAppStore";
import { RegisterRow } from "@/components/register/RegisterRow";
import { useWebSocket } from "@/hooks/useWebSocket";
import {
  packReadValue,
  packWriteValue,
  unpackResponseData,
  generateIniContent,
  sleep,
} from "@/lib/bitfield";
import type { DeviceInfo, Register, Page } from "@/types";
import {
  Save,
  Upload,
  RefreshCw,
  ChevronRight,
  Database,
  AlertCircle,
  Loader2,
  Search,
  X,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

// ─── Execute pageSetup writes before reading a page ──────────────────────────
// Confirmed backend protocol (commit 7a1ec18):
//   pageSetup is an optional array on Page: { addr, value }[]
//   Pack: ((addr << device.dataWidth) | value) | device.wrMask
//   Send each as a "set" message before reading any register on the page.

const CHANNEL_VALUE: Record<string, number> = {
  A: 0x0001,
  B: 0x0002,
  Both: 0x0003,
};

async function executePageSetup(
  page: Page,
  device: DeviceInfo,
  channelSelect: string,
  sendSet: (path: string, value: string) => Promise<void>
): Promise<void> {
  if (!page.pageSetup?.length) return;
  for (const entry of page.pageSetup) {
    const isChannelReg = entry.addr === 0x0020;
    const value = isChannelReg
      ? (CHANNEL_VALUE[channelSelect] ?? entry.value)
      : entry.value;
    const packed = (((entry.addr << device.dataWidth) | value) | device.wrMask) >>> 0;
    const hexStr = packed.toString(16).padStart(16, "0");
    await sendSet(device.busPath, hexStr);
  }
}

// ─── Derive chip name from busPath ────────────────────────────────────────────

function chipNameFromPath(busPath: string): string {
  return busPath.split("/")[3] ?? "unknown";
}

// ─── Build a DeviceInfo stub for a discovered instance ───────────────────────

function buildDiscoveredDevice(
  baseDev: DeviceInfo,
  newPath: string
): DeviceInfo {
  const parts = newPath.split("/");
  const instanceIdx = parts[4] ?? "?";
  return {
    ...baseDev,
    id: `${chipNameFromPath(newPath)}_${instanceIdx}`,
    busPath: newPath,
    desc: `${baseDev.desc} (inst ${instanceIdx})`,
  };
}

// ─── Register filter predicate ────────────────────────────────────────────────

function registerMatchesQuery(reg: Register, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  // Match register name
  if (reg.name.toLowerCase().includes(q)) return true;
  // Match register description
  if (reg.desc?.toLowerCase().includes(q)) return true;
  // Match hex address: "0082", "0x0082"
  const addrHex = reg.addrLow.toString(16).toLowerCase();
  if (addrHex.includes(q.replace("0x", ""))) return true;
  // Match decimal address
  if (String(reg.addrLow).includes(q)) return true;
  // Match field names
  if (reg.fields.some((f) => f.name.toLowerCase().includes(q))) return true;
  return false;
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
    registerErrors,
    clearRegisterErrors,
    setSchema,
    setIgnoreUpdates,
    addDevice,
    wsConnected,
    channelSelect,
    setChannelSelect,
  } = useAppStore();

  const { send, sendSet, sendSetGet, sendLs } = useWebSocket();

  // Search/filter state
  const [searchQuery, setSearchQuery] = useState("");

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

  // Reset search when page changes
  useEffect(() => {
    setSearchQuery("");
  }, [selectedPageIndex, selectedDeviceId]);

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

  // ─── Filtered registers ───────────────────────────────────────────────────

  const filteredRegisters = useMemo(
    () => currentPage.registers.filter((r) => registerMatchesQuery(r, searchQuery)),
    [currentPage.registers, searchQuery]
  );

  // Error count for current device
  const deviceErrorCount = Object.keys(registerErrors[device.id] || {}).length;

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
      // ── pageSetup: write MAC or other preamble registers before reading ──
      if (currentPage.pageSetup?.length) {
        try {
          await executePageSetup(currentPage, device, channelSelect, sendSet);
        } catch (err) {
          toast.error(`Page setup failed: ${err}`);
          return;
        }
      }

      const regsToRead = searchQuery ? filteredRegisters : currentPage.registers;
      for (const reg of regsToRead) {
        try {
          const readHex = packReadValue(device, reg.addrLow);
          const response = await sendSetGet(device.busPath, readHex);
          const data = unpackResponseData(response, device.dataWidth);
          setRegisterValue(device.id, reg.addrLow, data);
          setRegisterError(device.id, reg.addrLow, null);
          successCount++;
        } catch (err) {
          errorCount++;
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
        toast.success(`Refreshed ${successCount} registers`);
      } else {
        toast.warning(`${successCount} OK, ${errorCount} errors (see badges)`);
      }
    } finally {
      setIgnoreUpdates(false);
    }
  }, [
    wsConnected,
    currentPage,
    filteredRegisters,
    searchQuery,
    device,
    sendSet,
    sendSetGet,
    setRegisterValue,
    setRegisterError,
    setIgnoreUpdates,
    channelSelect,
  ]);

  // ─── Multi-instance LS discovery ─────────────────────────────────────────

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
          fetchSchema(newId)
            .then((s) => setSchema(newId, s))
            .catch(() => {
              if (schema) {
                setSchema(newId, { ...schema, device: newDev });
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

        {/* Error count badge */}
        {deviceErrorCount > 0 && (
          <button
            onClick={() => {
              if (window.confirm(`Clear all ${deviceErrorCount} error badges for ${device.name}?`)) {
                clearRegisterErrors(device.id);
                toast.success("Error badges cleared");
              }
            }}
            className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors"
            style={{
              background: "oklch(0.97 0.03 20)",
              border: "1px solid oklch(0.85 0.08 20)",
              color: "oklch(0.52 0.18 20)",
            }}
            title={`${deviceErrorCount} registers with errors — click to clear`}
          >
            <AlertCircle className="w-3 h-3" />
            {deviceErrorCount} error{deviceErrorCount !== 1 ? "s" : ""}
            <Trash2 className="w-3 h-3 ml-0.5 opacity-60" />
          </button>
        )}

        {/* Channel selector — overrides pageSetup MAC value at runtime */}
        <div className="flex items-center gap-0.5 border border-border rounded overflow-hidden">
          {(["A", "B", "Both"] as const).map((ch) => (
            <button
              key={ch}
              onClick={() => setChannelSelect(ch)}
              className="px-2 py-1 text-xs font-medium transition-colors"
              style={{
                background: channelSelect === ch
                  ? "oklch(0.54 0.19 240)"
                  : "oklch(1 0 0)",
                color: channelSelect === ch
                  ? "oklch(0.98 0 0)"
                  : "oklch(0.45 0.03 230)",
              }}
              title={`Channel ${ch}: MAC=0x${ch === "A" ? "0001" : ch === "B" ? "0002" : "0003"}`}
            >
              {ch}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {!wsConnected && (
          <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            <AlertCircle className="w-3 h-3" />
            <span>Demo mode</span>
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
        >
          <Save className="w-3.5 h-3.5" />
          Save INI
        </button>

        <button
          onClick={handleImportIni}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-sky-50 hover:border-sky-300 text-slate-600 hover:text-sky-700 transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          Load INI
        </button>
      </div>

      {/* Page tabs + search bar */}
      <div className="flex items-center gap-0 px-4 border-b border-border/60 bg-white/40 shrink-0 overflow-x-auto">
        {/* Page tabs */}
        {schema.pages.map((page, idx) => {
          const hasSetup = !!(page.pageSetup?.length);
          const setupTooltip = hasSetup
            ? `Pre-read setup: ${page.pageSetup!.map(s => `0x${s.addr.toString(16).toUpperCase()}=0x${s.value.toString(16).toUpperCase()}`).join(", ")}`
            : undefined;
          return (
            <button
              key={page.name}
              onClick={() => setSelectedPageIndex(idx)}
              className="px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors relative"
              title={setupTooltip}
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
              <span className="flex items-center gap-1">
                {page.name}
                {hasSetup && (
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full"
                    style={{ background: "oklch(0.65 0.18 145)" }}
                    title={setupTooltip}
                  />
                )}
              </span>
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
          );
        })}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Search input */}
        <div className="flex items-center gap-1.5 py-1.5">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter registers…"
              className="pl-6 pr-6 py-1 text-xs rounded border border-border bg-white focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400 w-44 text-slate-700 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {searchQuery && (
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {filteredRegisters.length} / {currentPage.registers.length}
            </span>
          )}
        </div>
      </div>

      {/* Register table */}
      <div className="flex-1 overflow-auto">
        {filteredRegisters.length === 0 && searchQuery ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <div className="text-center">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <div className="text-sm">
                No registers match <span className="font-mono-data text-slate-600">"{searchQuery}"</span>
              </div>
              <button
                onClick={() => setSearchQuery("")}
                className="mt-2 text-xs text-sky-600 hover:text-sky-700 underline"
              >
                Clear filter
              </button>
            </div>
          </div>
        ) : (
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
              {filteredRegisters.map((reg) => (
                <RegisterRow
                  key={reg.addrLow}
                  register={reg}
                  device={device}
                  page={currentPage}
                />
              ))}
            </tbody>
          </table>
        )}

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
          {schema.pages[selectedPageIndex].name}
        </span>
        {searchQuery ? (
          <span className="text-sky-600">
            {filteredRegisters.length} of {currentPage.registers.length} registers
          </span>
        ) : (
          <span>{currentPage.registers.length} registers</span>
        )}
        <span>
          {currentPage.registers.reduce((sum, r) => sum + r.fields.length, 0)} fields
        </span>
        {deviceErrorCount > 0 && (
          <span style={{ color: "oklch(0.52 0.18 20)" }}>
            {deviceErrorCount} error{deviceErrorCount !== 1 ? "s" : ""} (persisted)
          </span>
        )}
        <span className="font-mono-data ml-auto">{device.busPath}</span>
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
