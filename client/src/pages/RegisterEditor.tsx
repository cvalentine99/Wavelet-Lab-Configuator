// ─── RegisterEditor — uSDR Web Control Panel ────────────────────────────────
// Signal Lab Design System | Main register editing interface
// Toolbar (Save/Load INI) | Page tabs | Register table with field controls

import { useCallback } from "react";
import { useAppStore } from "@/store/useAppStore";
import { RegisterRow } from "@/components/register/RegisterRow";
import { useWebSocket } from "@/hooks/useWebSocket";
import {
  packReadValue,
  packWriteValue,
  unpackResponseData,
  generateIniContent,
  parseIniContent,
  sleep,
} from "@/lib/bitfield";
import {
  Save,
  Upload,
  RefreshCw,
  ChevronRight,
  Database,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

export function RegisterEditor() {
  const {
    selectedDeviceId,
    devices,
    schemas,
    selectedPageIndex,
    setSelectedPageIndex,
    registerValues,
    setRegisterValue,
    setIgnoreUpdates,
    wsConnected,
  } = useAppStore();

  const { sendSetGet, sendSet } = useWebSocket();

  const device = devices.find((d) => d.id === selectedDeviceId);
  const schema = selectedDeviceId ? schemas[selectedDeviceId] : null;

  if (!device || !schema) {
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

  const currentPage = schema.pages[selectedPageIndex];

  // ─── Read all registers on current page ──────────────────────────────────

  const handleRefreshPage = useCallback(async () => {
    if (!wsConnected) {
      toast.error("Not connected to backend");
      return;
    }

    setIgnoreUpdates(true);
    try {
      for (const reg of currentPage.registers) {
        const readHex = packReadValue(device, reg.addrLow);
        const response = await sendSetGet(device.busPath, readHex);
        const data = unpackResponseData(response, device.dataWidth);
        setRegisterValue(device.id, reg.addrLow, data);
      }
      toast.success(`Refreshed ${currentPage.name} page`);
    } catch (err) {
      toast.error(`Read failed: ${err}`);
    } finally {
      setIgnoreUpdates(false);
    }
  }, [
    wsConnected,
    currentPage,
    device,
    sendSetGet,
    setRegisterValue,
    setIgnoreUpdates,
  ]);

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

      const text = await file.text();
      const parsed = parseIniContent(text);
      if (!parsed) {
        toast.error("Failed to parse INI file");
        return;
      }

      const count = Object.keys(parsed).length;
      toast.info(`Importing ${count} registers (10ms delay between writes)...`);

      setIgnoreUpdates(true);
      try {
        for (const [addrStr, value] of Object.entries(parsed)) {
          const addr = Number(addrStr);
          setRegisterValue(device.id, addr, value);

          if (wsConnected) {
            const hexValue = packWriteValue(device, addr, value);
            await sendSet(device.busPath, hexValue);
            await sleep(10); // 10ms hardware requirement
          }
        }
        toast.success(`Imported ${count} registers`);
      } catch (err) {
        toast.error(`Import failed: ${err}`);
      } finally {
        setIgnoreUpdates(false);
      }
    };
    input.click();
  }, [device, wsConnected, setRegisterValue, setIgnoreUpdates, sendSet]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/60 bg-white/60 shrink-0">
        {/* Device info */}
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

        {/* Connection warning */}
        {!wsConnected && (
          <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            <AlertCircle className="w-3 h-3" />
            <span>Demo mode — not connected</span>
          </div>
        )}

        {/* Actions */}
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
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap w-32">
                Register
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap w-24">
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
        <span>
          {currentPage.registers.length} registers
        </span>
        <span>
          {currentPage.registers.reduce((sum, r) => sum + r.fields.length, 0)} fields
        </span>
        <span className="font-mono-data">
          {device.busPath}
        </span>
      </div>
    </div>
  );
}
