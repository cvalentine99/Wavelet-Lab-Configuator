// ─── Zustand App Store — uSDR Web Control Panel ─────────────────────────────
// Signal Lab Design System
// Critical: ignoreUpdates flag prevents write-back loops during register reads

import { create } from "zustand";
import type {
  AppStore,
  DeviceInfo,
  DeviceProperty,
  RegisterSchema,
  SensorDataPoint,
  SelectedView,
} from "@/types";
import {
  DEMO_DEVICES,
  DEMO_SCHEMA_ADF4002B,
  DEMO_SCHEMA_LMS7002M,
  DEMO_PROPERTIES,
  DEMO_SENSOR_PATHS,
} from "@/types";

const MAX_SENSOR_POINTS = 7200; // 2-hour rolling window at 1s interval

interface AppActions {
  // Connection
  setWsConnected: (connected: boolean) => void;
  setWsUrl: (url: string) => void;

  // Navigation
  setSelectedView: (view: SelectedView) => void;
  setSelectedDeviceId: (id: string | null) => void;
  setSelectedPageIndex: (index: number) => void;

  // Devices
  setDevices: (devices: DeviceInfo[]) => void;
  setSchema: (deviceId: string, schema: RegisterSchema) => void;

  // Register values
  setRegisterValue: (deviceId: string, addr: number, value: number) => void;
  getRegisterValue: (deviceId: string, addr: number) => number;

  // Properties
  setProperties: (properties: DeviceProperty[]) => void;
  updateProperty: (path: string, update: Partial<DeviceProperty>) => void;

  // Sensors
  setSensorPaths: (paths: string[]) => void;
  appendSensorData: (path: string, value: number) => void;
  setSensorPolling: (polling: boolean) => void;
  clearSensorData: () => void;

  // UI flags
  setIgnoreUpdates: (ignore: boolean) => void;
}

type FullStore = AppStore & AppActions;

export const useAppStore = create<FullStore>((set, get) => ({
  // ─── Initial State ──────────────────────────────────────────────────────
  wsConnected: false,
  wsUrl: "ws://localhost:8000/ws/pipe",

  selectedView: "general",
  selectedDeviceId: null,
  selectedPageIndex: 0,

  // Pre-load demo data so the UI is usable without a backend
  devices: DEMO_DEVICES,
  schemas: {
    adf4002b_0: DEMO_SCHEMA_ADF4002B,
    lms7002m_0: DEMO_SCHEMA_LMS7002M,
  },

  registerValues: {},
  properties: DEMO_PROPERTIES,

  sensorPaths: DEMO_SENSOR_PATHS,
  sensorData: {},
  sensorPolling: false,

  ignoreUpdates: false,

  // ─── Actions ────────────────────────────────────────────────────────────

  setWsConnected: (connected) => set({ wsConnected: connected }),
  setWsUrl: (url) => set({ wsUrl: url }),

  setSelectedView: (view) =>
    set({ selectedView: view, selectedPageIndex: 0 }),

  setSelectedDeviceId: (id) =>
    set({ selectedDeviceId: id, selectedPageIndex: 0 }),

  setSelectedPageIndex: (index) => set({ selectedPageIndex: index }),

  setDevices: (devices) => set({ devices }),

  setSchema: (deviceId, schema) =>
    set((state) => ({
      schemas: { ...state.schemas, [deviceId]: schema },
    })),

  setRegisterValue: (deviceId, addr, value) =>
    set((state) => ({
      registerValues: {
        ...state.registerValues,
        [deviceId]: {
          ...(state.registerValues[deviceId] || {}),
          [addr]: value,
        },
      },
    })),

  getRegisterValue: (deviceId, addr) => {
    const state = get();
    return state.registerValues[deviceId]?.[addr] ?? 0;
  },

  setProperties: (properties) => set({ properties }),

  updateProperty: (path, update) =>
    set((state) => ({
      properties: state.properties.map((p) =>
        p.path === path ? { ...p, ...update } : p
      ),
    })),

  setSensorPaths: (paths) => set({ sensorPaths: paths }),

  appendSensorData: (path, value) =>
    set((state) => {
      const existing = state.sensorData[path] || [];
      const time =
        existing.length > 0 ? existing[existing.length - 1].time + 1 : 0;
      const newPoint: SensorDataPoint = { time, value };

      let updated = [...existing, newPoint];
      if (updated.length > MAX_SENSOR_POINTS) {
        updated = updated.slice(updated.length - MAX_SENSOR_POINTS);
      }

      return {
        sensorData: {
          ...state.sensorData,
          [path]: updated,
        },
      };
    }),

  setSensorPolling: (polling) => set({ sensorPolling: polling }),

  clearSensorData: () => set({ sensorData: {} }),

  setIgnoreUpdates: (ignore) => set({ ignoreUpdates: ignore }),
}));
