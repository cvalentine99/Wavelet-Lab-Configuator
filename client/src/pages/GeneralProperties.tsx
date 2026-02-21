// ─── GeneralProperties — uSDR Web Control Panel ─────────────────────────────
// Signal Lab Design System | GET/SET interface for /dm/* parameters
// IBM Plex Sans | Status badges (OK/FAIL/loading/idle)

import React, { useState, useCallback } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { parseInputValue, numberToHexString } from "@/lib/bitfield";
import { Settings, ChevronDown, ChevronRight, Search } from "lucide-react";
import { toast } from "sonner";

function StatusBadge({
  status,
  error,
}: {
  status: "idle" | "loading" | "ok" | "error";
  error?: string;
}) {
  if (status === "ok") return <span className="status-ok">OK</span>;
  if (status === "error")
    return (
      <span className="status-error" title={error}>
        FAIL
      </span>
    );
  if (status === "loading")
    return <span className="status-loading">...</span>;
  return <span className="status-idle">—</span>;
}

interface PropertyRowProps {
  path: string;
  value?: number;
  status: "idle" | "loading" | "ok" | "error";
  error?: string;
  unit?: string;
  description?: string;
}

function PropertyRow({
  path,
  value,
  status,
  error,
  unit,
  description,
}: PropertyRowProps) {
  const [inputValue, setInputValue] = useState(
    value !== undefined ? String(value) : ""
  );
  const { updateProperty, wsConnected } = useAppStore();
  const { sendGet, sendSet } = useWebSocket();

  const handleGet = useCallback(async () => {
    if (!wsConnected) {
      toast.error("Not connected");
      return;
    }
    updateProperty(path, { status: "loading" });
    try {
      // Backend returns value as 16-char hex string (full 64-bit)
      // For /dm/* paths the value is a plain integer encoded as hex
      const hexResponse = await sendGet(path);
      // Parse as unsigned 32-bit (mask to avoid negative numbers for large values)
      const numValue = (parseInt(hexResponse.slice(-8), 16) >>> 0);
      updateProperty(path, { status: "ok", value: numValue, error: undefined });
      setInputValue(String(numValue));
    } catch (err) {
      updateProperty(path, {
        status: "error",
        error: String(err),
      });
    }
  }, [path, wsConnected, updateProperty, sendGet]);

  const handleSet = useCallback(async () => {
    if (!wsConnected) {
      toast.error("Not connected");
      return;
    }
    const parsed = parseInputValue(inputValue);
    if (parsed === null) {
      toast.error(`Invalid value: ${inputValue}`);
      return;
    }
    updateProperty(path, { status: "loading" });
    try {
      const hexValue = numberToHexString(parsed);
      await sendSet(path, hexValue);
      updateProperty(path, { status: "ok", value: parsed, error: undefined });
    } catch (err) {
      updateProperty(path, {
        status: "error",
        error: String(err),
      });
    }
  }, [path, inputValue, wsConnected, updateProperty, sendSet]);

  // Extract the last segment of the path for display
  const pathParts = path.split("/");
  const shortName = pathParts[pathParts.length - 1];
  const pathPrefix = pathParts.slice(0, -1).join("/") + "/";

  return (
    <tr className="reg-row group">
      {/* Path */}
      <td className="px-3 py-2 align-middle">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-0">
            <span className="font-mono-data text-xs text-slate-400">
              {pathPrefix}
            </span>
            <span className="font-mono-data text-xs font-semibold text-slate-700">
              {shortName}
            </span>
          </div>
          {description && (
            <span className="text-xs text-slate-400 mt-0.5">{description}</span>
          )}
        </div>
      </td>

      {/* Unit */}
      <td className="px-2 py-2 align-middle whitespace-nowrap">
        {unit && unit !== "-" && (
          <span className="text-xs text-slate-400 font-mono-data">{unit}</span>
        )}
      </td>

      {/* Value input */}
      <td className="px-2 py-2 align-middle">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSet();
          }}
          placeholder="0 or 0x... or 900e6"
          className="font-mono-data text-xs border border-border rounded px-2 py-1 w-36 bg-white focus:outline-none focus:ring-1 focus:ring-sky-500 placeholder:text-slate-300"
        />
      </td>

      {/* Current value display */}
      <td className="px-2 py-2 align-middle whitespace-nowrap">
        {value !== undefined && (
          <span className="lcd-display" style={{ minWidth: "auto", fontSize: "11px" }}>
            {value.toString(16).toUpperCase().padStart(8, "0")}
          </span>
        )}
      </td>

      {/* GET button */}
      <td className="px-2 py-2 align-middle whitespace-nowrap">
        <button
          onClick={handleGet}
          disabled={!wsConnected}
          className="text-xs px-2 py-1 rounded border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
        >
          GET
        </button>
      </td>

      {/* SET button */}
      <td className="px-2 py-2 align-middle whitespace-nowrap">
        <button
          onClick={handleSet}
          disabled={!wsConnected}
          className="text-xs px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
        >
          SET
        </button>
      </td>

      {/* Status */}
      <td className="px-2 py-2 align-middle whitespace-nowrap">
        <StatusBadge status={status} error={error} />
      </td>
    </tr>
  );
}

// ─── Group rows by path prefix ───────────────────────────────────────────────

function groupByPrefix(
  properties: import("@/types").DeviceProperty[]
) {
  const groups: Record<string, typeof properties> = {};
  for (const prop of properties) {
    const parts = prop.path.split("/");
    // Use first 3 segments as group key: /dm/sdr, /dm/sensor, /ll/sdr, etc.
    const groupKey = parts.slice(0, 3).join("/") || "/";
    if (!groups[groupKey]) groups[groupKey] = [];
    groups[groupKey].push(prop);
  }
  return groups;
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function GeneralProperties() {
  const { properties, wsConnected } = useAppStore();
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const filtered = search
    ? properties.filter(
        (p) =>
          p.path.toLowerCase().includes(search.toLowerCase()) ||
          p.description?.toLowerCase().includes(search.toLowerCase())
      )
    : properties;

  const groups = groupByPrefix(filtered);

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border/60 bg-white/60 shrink-0">
        <Settings className="w-4 h-4 text-sky-600" />
        <span className="text-sm font-semibold text-slate-800">
          General Properties
        </span>
        <span className="text-xs text-slate-400">
          /dm/* and /ll/* parameters
        </span>

        <div className="flex-1" />

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter paths..."
            className="text-xs pl-7 pr-3 py-1.5 border border-border rounded bg-white focus:outline-none focus:ring-1 focus:ring-sky-500 w-48"
          />
        </div>

        {!wsConnected && (
          <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            Demo mode
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50/90 backdrop-blur-sm border-b border-border/60">
              <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Path
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-14">
                Unit
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-40">
                Input
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-28">
                Current
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-14">
                GET
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-14">
                SET
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide w-16">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(groups).map(([groupKey, groupProps]) => (
              <React.Fragment key={groupKey}>
                {/* Group header row */}
                <tr
                  key={`group-${groupKey}`}
                  className="bg-slate-50/60 cursor-pointer hover:bg-slate-100/60 transition-colors"
                  onClick={() => toggleGroup(groupKey)}
                >
                  <td
                    colSpan={7}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-500"
                  >
                    <div className="flex items-center gap-1.5">
                      {collapsed[groupKey] ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      <span className="font-mono-data">{groupKey}/*</span>
                      <span className="text-slate-400 font-normal">
                        ({groupProps.length})
                      </span>
                    </div>
                  </td>
                </tr>

                {/* Property rows */}
                {!collapsed[groupKey] &&
                  groupProps.map((prop: import("@/types").DeviceProperty) => (
                    <PropertyRow key={prop.path} {...prop} />
                  ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <div className="text-center">
              <Settings className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <div className="text-sm">No properties match your search</div>
            </div>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="px-4 py-1.5 border-t border-border/60 bg-white/40 text-xs text-slate-400 flex items-center gap-4 shrink-0">
        <span>{properties.length} parameters</span>
        <span>
          Input: integer, hex (0x...), or scientific (900e6)
        </span>
      </div>
    </div>
  );
}
