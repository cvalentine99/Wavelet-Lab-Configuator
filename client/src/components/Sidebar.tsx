// ─── Sidebar — uSDR Web Control Panel ───────────────────────────────────────
// Signal Lab Design System | Deep slate sidebar with cyan accents
// IBM Plex Sans | Bus type badges (SPI=cyan, I2C=amber, VIRTUAL=gray)

import { useAppStore } from "@/store/useAppStore";
import type { DeviceInfo } from "@/types";
import {
  Cpu,
  Settings,
  Activity,
  ChevronRight,
  Zap,
  CircuitBoard,
  Radio,
  Network,
  BookOpen,
} from "lucide-react";

function BusTypeBadge({ busType }: { busType: DeviceInfo["busType"] }) {
  if (busType === "spi") return <span className="badge-spi">SPI</span>;
  if (busType === "i2c") return <span className="badge-i2c">I2C</span>;
  return <span className="badge-virtual">VIRT</span>;
}

function DeviceIcon({ busType }: { busType: DeviceInfo["busType"] }) {
  if (busType === "spi")
    return <CircuitBoard className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
  if (busType === "i2c")
    return <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  return <Cpu className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
}

export function Sidebar() {
  const {
    devices,
    selectedView,
    selectedDeviceId,
    setSelectedView,
    setSelectedDeviceId,
  } = useAppStore();

  const handleDeviceClick = (device: DeviceInfo) => {
    setSelectedDeviceId(device.id);
    setSelectedView("device");
  };

  const handleGeneralClick = () => {
    setSelectedDeviceId(null);
    setSelectedView("general");
  };

  const handleSensorsClick = () => {
    setSelectedDeviceId(null);
    setSelectedView("sensors");
  };

  const handleArchClick = () => {
    setSelectedDeviceId(null);
    setSelectedView("architecture" as any);
  };

  const handleBlueprintClick = () => {
    setSelectedDeviceId(null);
    setSelectedView("blueprint" as any);
  };

  return (
    <aside className="w-60 shrink-0 flex flex-col h-full overflow-hidden"
      style={{ background: "oklch(0.155 0.025 255)" }}>
      {/* Header */}
      <div className="px-4 py-3 border-b"
        style={{ borderColor: "oklch(0.25 0.025 255)" }}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md flex items-center justify-center"
            style={{ background: "oklch(0.54 0.19 240)" }}>
            <Radio className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white leading-tight">
              uSDR Control
            </div>
            <div className="text-xs" style={{ color: "oklch(0.55 0.04 220)" }}>
              v0.1.0
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto py-2">
        {/* REGISTERS section */}
        <div className="px-3 pt-2 pb-1">
          <span className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "oklch(0.45 0.04 220)" }}>
            Registers
          </span>
        </div>

        <div className="space-y-0.5 px-2">
          {devices.map((device) => {
            const isActive =
              selectedView === "device" && selectedDeviceId === device.id;
            return (
              <button
                key={device.id}
                onClick={() => handleDeviceClick(device)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-all group"
                style={{
                  background: isActive
                    ? "oklch(0.25 0.06 240 / 0.5)"
                    : "transparent",
                  borderLeft: isActive
                    ? "2px solid oklch(0.65 0.18 205)"
                    : "2px solid transparent",
                }}
              >
                <DeviceIcon busType={device.busType} />
                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-medium truncate"
                    style={{
                      color: isActive
                        ? "oklch(0.92 0.01 220)"
                        : "oklch(0.72 0.02 220)",
                    }}
                  >
                    {device.name}
                  </div>
                  <div
                    className="text-xs truncate"
                    style={{ color: "oklch(0.48 0.03 220)" }}
                  >
                    {device.desc}
                  </div>
                </div>
                <BusTypeBadge busType={device.busType} />
              </button>
            );
          })}
        </div>

        {/* Divider */}
        <div className="mx-3 my-3 border-t"
          style={{ borderColor: "oklch(0.25 0.025 255)" }} />

        {/* CONTROLS section */}
        <div className="px-3 pb-1">
          <span className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "oklch(0.45 0.04 220)" }}>
            Controls
          </span>
        </div>

        <div className="px-2">
          <button
            onClick={handleGeneralClick}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-all"
            style={{
              background:
                selectedView === "general"
                  ? "oklch(0.25 0.06 240 / 0.5)"
                  : "transparent",
              borderLeft:
                selectedView === "general"
                  ? "2px solid oklch(0.65 0.18 205)"
                  : "2px solid transparent",
            }}
          >
            <Settings
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  selectedView === "general"
                    ? "oklch(0.65 0.18 205)"
                    : "oklch(0.55 0.04 220)",
              }}
            />
            <span
              className="text-xs font-medium"
              style={{
                color:
                  selectedView === "general"
                    ? "oklch(0.92 0.01 220)"
                    : "oklch(0.72 0.02 220)",
              }}
            >
              General
            </span>
            {selectedView === "general" && (
              <ChevronRight className="w-3 h-3 ml-auto"
                style={{ color: "oklch(0.65 0.18 205)" }} />
            )}
          </button>
        </div>

        {/* Divider */}
        <div className="mx-3 my-3 border-t"
          style={{ borderColor: "oklch(0.25 0.025 255)" }} />

        {/* DOCS section */}
        <div className="px-3 pb-1">
          <span className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "oklch(0.45 0.04 220)" }}>
            Docs
          </span>
        </div>

        <div className="px-2">
          <button
            onClick={handleArchClick}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-all"
            style={{
              background:
                (selectedView as string) === "architecture"
                  ? "oklch(0.25 0.06 240 / 0.5)"
                  : "transparent",
              borderLeft:
                (selectedView as string) === "architecture"
                  ? "2px solid oklch(0.65 0.18 205)"
                  : "2px solid transparent",
            }}
          >
            <Network
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  (selectedView as string) === "architecture"
                    ? "oklch(0.65 0.18 205)"
                    : "oklch(0.55 0.04 220)",
              }}
            />
            <span
              className="text-xs font-medium"
              style={{
                color:
                  (selectedView as string) === "architecture"
                    ? "oklch(0.92 0.01 220)"
                    : "oklch(0.72 0.02 220)",
              }}
            >
              Architecture
            </span>
          </button>
        </div>

        <div className="px-2 mt-0.5">
          <button
            onClick={handleBlueprintClick}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-all"
            style={{
              background:
                (selectedView as string) === "blueprint"
                  ? "oklch(0.25 0.06 240 / 0.5)"
                  : "transparent",
              borderLeft:
                (selectedView as string) === "blueprint"
                  ? "2px solid oklch(0.65 0.18 205)"
                  : "2px solid transparent",
            }}
          >
            <BookOpen
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  (selectedView as string) === "blueprint"
                    ? "oklch(0.65 0.18 205)"
                    : "oklch(0.55 0.04 220)",
              }}
            />
            <span
              className="text-xs font-medium"
              style={{
                color:
                  (selectedView as string) === "blueprint"
                    ? "oklch(0.92 0.01 220)"
                    : "oklch(0.72 0.02 220)",
              }}
            >
              Blueprint
            </span>
          </button>
        </div>

        {/* Divider */}
        <div className="mx-3 my-3 border-t"
          style={{ borderColor: "oklch(0.25 0.025 255)" }} />

        {/* MONITORING section */}
        <div className="px-3 pb-1">
          <span className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "oklch(0.45 0.04 220)" }}>
            Monitoring
          </span>
        </div>

        <div className="px-2">
          <button
            onClick={handleSensorsClick}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-all"
            style={{
              background:
                selectedView === "sensors"
                  ? "oklch(0.25 0.06 240 / 0.5)"
                  : "transparent",
              borderLeft:
                selectedView === "sensors"
                  ? "2px solid oklch(0.65 0.18 205)"
                  : "2px solid transparent",
            }}
          >
            <Activity
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  selectedView === "sensors"
                    ? "oklch(0.65 0.18 205)"
                    : "oklch(0.55 0.04 220)",
              }}
            />
            <span
              className="text-xs font-medium"
              style={{
                color:
                  selectedView === "sensors"
                    ? "oklch(0.92 0.01 220)"
                    : "oklch(0.72 0.02 220)",
              }}
            >
              Sensors
            </span>
            {selectedView === "sensors" && (
              <ChevronRight className="w-3 h-3 ml-auto"
                style={{ color: "oklch(0.65 0.18 205)" }} />
            )}
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2 border-t text-xs"
        style={{
          borderColor: "oklch(0.25 0.025 255)",
          color: "oklch(0.38 0.03 220)",
        }}>
        <div>Wavelet Lab xMASS SDR</div>
        <div className="font-mono-data text-xs" style={{ fontSize: "10px" }}>
          FastAPI + WebSocket
        </div>
      </div>
    </aside>
  );
}
