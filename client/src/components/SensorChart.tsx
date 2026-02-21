// ─── SensorChart — uSDR Web Control Panel ───────────────────────────────────
// Signal Lab Design System | uPlot time-series chart with proper initialization

import { useEffect, useRef, useCallback } from "react";
import type { SensorDataPoint } from "@/types";
import { SENSOR_COLORS } from "@/types";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

interface SensorChartProps {
  sensorPaths: string[];
  sensorData: Record<string, SensorDataPoint[]>;
}

export function SensorChart({ sensorPaths, sensorData }: SensorChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const pathsRef = useRef<string[]>(sensorPaths);

  const buildData = useCallback(
    (paths: string[]): uPlot.AlignedData => {
      if (paths.length === 0) return [[0], [NaN]];

      // Find path with most data
      let maxLen = 0;
      let refPath = paths[0];
      for (const p of paths) {
        const len = (sensorData[p] || []).length;
        if (len > maxLen) {
          maxLen = len;
          refPath = p;
        }
      }
      if (maxLen === 0) return [[0], [NaN]];

      const refPts = sensorData[refPath] || [];
      const timeArr = refPts.map((_, i) => i);
      const result: number[][] = [timeArr];

      for (const p of paths) {
        const pts = sensorData[p] || [];
        // Align to time array length
        const values: number[] = [];
        for (let i = 0; i < timeArr.length; i++) {
          values.push(pts[i] !== undefined ? pts[i].value : NaN);
        }
        result.push(values);
      }

      return result as uPlot.AlignedData;
    },
    [sensorData]
  );

  const createPlot = useCallback(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.offsetWidth;
    if (width === 0) return; // Not mounted yet

    // Destroy existing
    if (plotRef.current) {
      plotRef.current.destroy();
      plotRef.current = null;
    }

    const paths = pathsRef.current;
    const series: uPlot.Series[] = [
      {},
      ...paths.map((path, i) => ({
        label: path.split("/").pop() || path,
        stroke: SENSOR_COLORS[i % SENSOR_COLORS.length],
        width: 2,
        spanGaps: true,
      })),
    ];

    const opts: uPlot.Options = {
      width,
      height: 260,
      series,
      scales: {
        x: { time: false },  // treat x as sample index, not timestamp
      },
      axes: [
        {
          label: "Sample",
          stroke: "#64748b",
          grid: { stroke: "#e2e8f0", width: 1 },
          ticks: { stroke: "#e2e8f0" },
          values: (_u, vals) => vals.map((v) => String(Math.round(v))),
        },
        {
          label: "Value",
          stroke: "#64748b",
          grid: { stroke: "#e2e8f0", width: 1 },
          ticks: { stroke: "#e2e8f0" },
        },
      ],
      cursor: { show: true },
      legend: { show: false },
      padding: [8, 16, 8, 8],
    };

    const data = buildData(paths);
    plotRef.current = new uPlot(opts, data, containerRef.current);
  }, [buildData]);

  // Create plot on mount
  useEffect(() => {
    // Use RAF to ensure container has dimensions
    const raf = requestAnimationFrame(() => {
      createPlot();
    });
    return () => {
      cancelAnimationFrame(raf);
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, []);

  // Recreate when paths change
  useEffect(() => {
    pathsRef.current = sensorPaths;
    createPlot();
  }, [sensorPaths, createPlot]);

  // Update data only (no recreate) when sensorData changes
  useEffect(() => {
    if (!plotRef.current) {
      createPlot();
      return;
    }
    const data = buildData(pathsRef.current);
    try {
      plotRef.current.setData(data);
    } catch {
      createPlot();
    }
  }, [sensorData, buildData, createPlot]);

  // Handle resize
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => {
      if (plotRef.current && containerRef.current) {
        const w = containerRef.current.offsetWidth;
        if (w > 0) {
          plotRef.current.setSize({ width: w, height: 260 });
        }
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full bg-white rounded-lg border border-border overflow-hidden"
      style={{ minHeight: 276 }}
    />
  );
}
