// ─── SensorDashboard — uSDR Web Control Panel ───────────────────────────────
// Signal Lab Design System | Real-time sensor charts with uPlot
// Rolling 7200-point buffer | Server-push subscriptions | Color-coded legend
//
// Confirmed backend protocol:
//   Subscribe: {"type":"subscribe","paths":["/dm/sensor/temp","/dm/sensor/freqpps"],"intervalMs":1000}
//   Push:      {"type":"sensor","data":{"/dm/sensor/temp":8416,"/dm/sensor/freqpps":0}}
//   Unsubscribe: {"type":"unsubscribe","paths":[...]}
//
// Sensor scaling (confirmed from live hardware test):
//   /dm/sensor/temp    → raw integer ÷ 256.0 = Celsius  (raw 8416 → 32.9°C)
//   /dm/sensor/freqpps → raw integer = Hz directly (no scaling needed)

import { useEffect, useRef, useCallback } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Activity, Play, Square, Trash2, TrendingUp, Wifi, WifiOff } from "lucide-react";
import { SENSOR_COLORS } from "@/types";
import { SensorChart } from "@/components/SensorChart";

// ─── Sensor Legend Item ───────────────────────────────────────────────────────

function SensorLegendItem({
  path,
  color,
  latestValue,
}: {
  path: string;
  color: string;
  latestValue: number | undefined;
}) {
  const shortName = path.split("/").pop() || path;
  const isTemp = path.includes("/temp");
  const isFreq = path.includes("freq");
  const unit = isTemp ? "°C" : isFreq ? "Hz" : "";

  // Format display value
  const displayValue = latestValue !== undefined
    ? isTemp
      ? latestValue.toFixed(1)
      : isFreq
        ? latestValue >= 1e6
          ? `${(latestValue / 1e6).toFixed(3)}M`
          : latestValue >= 1e3
            ? `${(latestValue / 1e3).toFixed(1)}k`
            : String(Math.round(latestValue))
        : latestValue.toFixed(2)
    : undefined;

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded border border-border bg-white/60">
      <span
        className="w-3 h-3 rounded-full shrink-0"
        style={{ background: color }}
      />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-slate-700 truncate">
          {shortName}
        </div>
        <div className="font-mono-data text-xs text-slate-400 truncate">
          {path}
        </div>
      </div>
      <div className="text-right">
        {displayValue !== undefined ? (
          <span className="font-mono-data text-sm font-bold text-slate-800">
            {displayValue}
            <span className="text-xs font-normal text-slate-400 ml-0.5">
              {unit}
            </span>
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SensorDashboard() {
  const {
    sensorPaths,
    sensorData,
    sensorPolling,
    setSensorPolling,
    clearSensorData,
    wsConnected,
    appendSensorData,
  } = useAppStore();

  const { send, sendLs } = useWebSocket();

  // Demo mode: generate fake sensor data when not connected
  const demoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // On connect: discover sensor paths via LS
  useEffect(() => {
    if (wsConnected) {
      sendLs("/dm/sensor/*")
        .then((paths) => {
          if (paths.length > 0) {
            useAppStore.getState().setSensorPaths(paths);
          }
        })
        .catch(() => {
          // Not fatal — keep existing paths
        });
    }
  }, [wsConnected, sendLs]);

  const startPolling = useCallback(() => {
    if (wsConnected) {
      // Real backend: use server-push subscription
      send({
        type: "subscribe",
        paths: sensorPaths,
        intervalMs: 1000,
      });
    } else {
      // Demo mode: simulate sensor data locally
      // Simulated temp: 30–40°C with noise (mimics raw ÷ 256 output)
      // Simulated freqpps: ~10MHz with small drift
      demoIntervalRef.current = setInterval(() => {
        const temp = 32 + Math.random() * 8 + Math.sin(Date.now() / 5000) * 2;
        const freq = 10_000_000 + (Math.random() - 0.5) * 100;
        appendSensorData("/dm/sensor/temp", temp);
        appendSensorData("/dm/sensor/freqpps", freq);
      }, 1000);
    }
    setSensorPolling(true);
  }, [wsConnected, sensorPaths, send, setSensorPolling, appendSensorData]);

  const stopPolling = useCallback(() => {
    if (wsConnected) {
      send({ type: "unsubscribe", paths: sensorPaths });
    }
    if (demoIntervalRef.current) {
      clearInterval(demoIntervalRef.current);
      demoIntervalRef.current = null;
    }
    setSensorPolling(false);
  }, [wsConnected, sensorPaths, send, setSensorPolling]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (demoIntervalRef.current) {
        clearInterval(demoIntervalRef.current);
      }
    };
  }, []);

  const totalPoints = (sensorPaths as string[]).reduce(
    (sum: number, p: string) => sum + (sensorData[p]?.length || 0),
    0
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border/60 bg-white/60 shrink-0">
        <Activity className="w-4 h-4 text-sky-600" />
        <span className="text-sm font-semibold text-slate-800">
          Sensor Dashboard
        </span>
        <span className="text-xs text-slate-400">
          Real-time monitoring
        </span>

        <div className="flex-1" />

        {/* Connection / mode indicator */}
        {wsConnected ? (
          <div className="flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
            <Wifi className="w-3 h-3" />
            Live hardware
          </div>
        ) : (
          <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            <WifiOff className="w-3 h-3" />
            Demo mode — simulated data
          </div>
        )}

        <button
          onClick={() => { clearSensorData(); }}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-border bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600 transition-colors"
          title="Clear all sensor data"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>

        {sensorPolling ? (
          <button
            onClick={stopPolling}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors"
          >
            <Square className="w-3.5 h-3.5" />
            Stop
          </button>
        ) : (
          <button
            onClick={startPolling}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            Start
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* Chart */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Time Series
            </span>
            {sensorPolling && (
              <span className="flex items-center gap-1 text-xs text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 pulse-connected" />
                Live
              </span>
            )}
          </div>
          <SensorChart sensorPaths={sensorPaths} sensorData={sensorData} />
        </div>

        {/* Legend */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Channels
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {(sensorPaths as string[]).map((path: string, i: number) => {
              const pts = sensorData[path] || [];
              const latest = pts.length > 0 ? pts[pts.length - 1].value : undefined;
              return (
                <SensorLegendItem
                  key={path}
                  path={path}
                  color={SENSOR_COLORS[i % SENSOR_COLORS.length]}
                  latestValue={latest}
                />
              );
            })}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-lg border border-border p-3">
            <div className="text-xs text-slate-400 mb-1">Channels</div>
            <div className="font-mono-data text-lg font-bold text-slate-800">
              {sensorPaths.length}
            </div>
          </div>
          <div className="bg-white rounded-lg border border-border p-3">
            <div className="text-xs text-slate-400 mb-1">Total Points</div>
            <div className="font-mono-data text-lg font-bold text-slate-800">
              {totalPoints.toLocaleString()}
            </div>
          </div>
          <div className="bg-white rounded-lg border border-border p-3">
            <div className="text-xs text-slate-400 mb-1">Buffer Max</div>
            <div className="font-mono-data text-lg font-bold text-slate-800">
              7,200
            </div>
            <div className="text-xs text-slate-400">2h @ 1s</div>
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div className="px-4 py-1.5 border-t border-border/60 bg-white/40 text-xs text-slate-400 flex items-center gap-4 shrink-0">
        <span>Interval: 1000ms</span>
        <span>Buffer: 7200 points max</span>
        <span>Scaling: temp÷256=°C | freqpps=Hz</span>
        <span>
          {sensorPolling ? (
            <span className="text-emerald-600">● {wsConnected ? "Server-push active" : "Demo polling active"}</span>
          ) : (
            <span>○ Polling stopped</span>
          )}
        </span>
      </div>
    </div>
  );
}
