// ─── SensorDashboard — uSDR Web Control Panel ───────────────────────────────
// Signal Lab Design System | Real-time sensor charts with uPlot
// Rolling 7200-point buffer | 1s polling interval | Color-coded legend

import { useEffect, useRef, useCallback } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Activity, Play, Square, Trash2, TrendingUp } from "lucide-react";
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
  const unit = path.includes("temp") ? "°C" : path.includes("freq") ? "Hz" : "";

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
        {latestValue !== undefined ? (
          <span className="font-mono-data text-sm font-bold text-slate-800">
            {latestValue.toFixed(path.includes("temp") ? 1 : 0)}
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
  const { send } = useWebSocket();

  // Demo mode: generate fake sensor data when not connected
  const demoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startPolling = useCallback(() => {
    if (wsConnected) {
      send({
        type: "subscribe",
        paths: sensorPaths,
        intervalMs: 1000,
      });
    } else {
      // Demo mode: simulate sensor data
      demoIntervalRef.current = setInterval(() => {
        const temp = 32 + Math.random() * 8 + Math.sin(Date.now() / 5000) * 2;
        const freq = 10000000 + (Math.random() - 0.5) * 100;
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
      if (sensorPolling) {
        if (wsConnected) {
          send({ type: "unsubscribe", paths: sensorPaths });
        }
        if (demoIntervalRef.current) {
          clearInterval(demoIntervalRef.current);
        }
      }
    };
  }, []);

  const totalPoints = sensorPaths.reduce(
    (sum, p) => sum + (sensorData[p]?.length || 0),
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

        {!wsConnected && (
          <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            Demo mode — simulated data
          </div>
        )}

        <button
          onClick={clearSensorData}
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
            {sensorPaths.map((path, i) => {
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
        <span>Y-axis: raw / 256.0</span>
        <span>
          {sensorPolling ? (
            <span className="text-emerald-600">● Polling active</span>
          ) : (
            <span>○ Polling stopped</span>
          )}
        </span>
      </div>
    </div>
  );
}
