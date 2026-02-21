// ─── SensorChart — uSDR Web Control Panel ───────────────────────────────────
// Signal Lab Design System | uPlot time-series chart
// Per-channel panels: each path gets its own Y-axis scale so
// temperature (°C, ~30-80) and frequency (Hz, ~10,000,000) don't compete.

import { useEffect, useRef, useCallback } from "react";
import type { SensorDataPoint } from "@/types";
import { SENSOR_COLORS } from "@/types";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

interface SingleChannelChartProps {
  path: string;
  data: SensorDataPoint[];
  color: string;
  unit: string;
  label: string;
}

function SingleChannelChart({ path, data, color, unit, label }: SingleChannelChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);

  const buildData = useCallback((): uPlot.AlignedData => {
    if (data.length === 0) return [[0], [NaN]];
    const timeArr = data.map((_, i) => i);
    const valArr = data.map((p) => p.value);
    return [timeArr, valArr];
  }, [data]);

  const createPlot = useCallback(() => {
    if (!containerRef.current) return;
    const width = containerRef.current.offsetWidth;
    if (width === 0) return;

    if (plotRef.current) {
      plotRef.current.destroy();
      plotRef.current = null;
    }

    const opts: uPlot.Options = {
      width,
      height: 180,
      series: [
        {},
        {
          label,
          stroke: color,
          width: 2,
          spanGaps: true,
          fill: color + "18",
        },
      ],
      scales: {
        x: { time: false },
        y: { auto: true },
      },
      axes: [
        {
          label: "Sample",
          stroke: "#94a3b8",
          grid: { stroke: "#e2e8f0", width: 1 },
          ticks: { stroke: "#e2e8f0" },
          values: (_u, vals) => vals.map((v) => String(Math.round(v))),
          size: 40,
        },
        {
          label: unit,
          stroke: "#94a3b8",
          grid: { stroke: "#e2e8f0", width: 1 },
          ticks: { stroke: "#e2e8f0" },
          values: (_u, vals) =>
            vals.map((v) => {
              if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
              if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
              return v.toFixed(unit === "°C" ? 1 : 0);
            }),
          size: unit === "Hz" ? 72 : 52,
        },
      ],
      cursor: { show: true },
      legend: { show: false },
      padding: [8, 16, 4, 4],
    };

    plotRef.current = new uPlot(opts, buildData(), containerRef.current);
  }, [buildData, color, label, unit]);

  // Mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => createPlot());
    return () => {
      cancelAnimationFrame(raf);
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, []);

  // Update data
  useEffect(() => {
    if (!plotRef.current) {
      createPlot();
      return;
    }
    try {
      plotRef.current.setData(buildData());
    } catch {
      createPlot();
    }
  }, [data, buildData, createPlot]);

  // Resize
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => {
      if (plotRef.current && containerRef.current) {
        const w = containerRef.current.offsetWidth;
        if (w > 0) plotRef.current.setSize({ width: w, height: 180 });
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full bg-white rounded-lg border border-border overflow-hidden"
      style={{ minHeight: 196 }}
    />
  );
}

// ─── Determine unit and label from sensor path ────────────────────────────────

function sensorMeta(path: string): { unit: string; label: string } {
  const name = path.split("/").pop() ?? path;
  if (path.includes("/temp")) return { unit: "°C", label: "Temperature" };
  if (path.includes("/freqpps")) return { unit: "Hz", label: "PPS Frequency" };
  if (path.includes("/volt")) return { unit: "V", label: "Voltage" };
  if (path.includes("/current")) return { unit: "A", label: "Current" };
  if (path.includes("/power")) return { unit: "dBm", label: "Power" };
  return { unit: "", label: name };
}

// ─── Multi-channel chart container ───────────────────────────────────────────

interface SensorChartProps {
  sensorPaths: string[];
  sensorData: Record<string, SensorDataPoint[]>;
}

export function SensorChart({ sensorPaths, sensorData }: SensorChartProps) {
  if (sensorPaths.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-slate-400 text-sm">
        No sensor paths available
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {sensorPaths.map((path, i) => {
        const { unit, label } = sensorMeta(path);
        const data = sensorData[path] ?? [];
        const color = SENSOR_COLORS[i % SENSOR_COLORS.length];
        return (
          <div key={path}>
            {/* Channel header */}
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: color }}
              />
              <span className="text-xs font-semibold text-slate-700">{label}</span>
              <span className="font-mono-data text-xs text-slate-400">{path}</span>
              <span className="ml-auto text-xs text-slate-400">
                {data.length > 0
                  ? `${data[data.length - 1].value.toFixed(unit === "°C" ? 2 : 0)} ${unit}`
                  : "—"}
              </span>
            </div>
            <SingleChannelChart
              path={path}
              data={data}
              color={color}
              unit={unit}
              label={label}
            />
          </div>
        );
      })}
    </div>
  );
}
