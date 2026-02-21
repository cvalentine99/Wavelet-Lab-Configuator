// ─── Zustand App Store — uSDR Web Control Panel ─────────────────────────────
// Signal Lab Design System
// Critical: ignoreUpdates flag prevents write-back loops during register reads
// Backend: /api/devices → DeviceInfo[], /api/devices/:id/schema → RegisterSchema
//
// Persistence:
//   registerErrors → localStorage["usdr_register_errors"] (hardware map across sessions)
//   wsUrl          → localStorage["usdr_ws_url"]

import { create } from "zustand";
import type {
  AppStore,
  ChannelSelect,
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

// ─── localStorage helpers ─────────────────────────────────────────────────────

const LS_ERRORS_KEY = "usdr_register_errors";

function loadErrorsFromStorage(): RegisterErrorMap {
  try {
    const raw = localStorage.getItem(LS_ERRORS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as RegisterErrorMap;
  } catch {
    return {};
  }
}

function saveErrorsToStorage(errors: RegisterErrorMap) {
  try {
    localStorage.setItem(LS_ERRORS_KEY, JSON.stringify(errors));
  } catch {
    // Quota exceeded — silently ignore
  }
}

// ─── API helpers ─────────────────────────────────────────────────────────────

function getApiBase(): string {
  const stored = localStorage.getItem("usdr_api_base");
  if (stored) return stored;
  return `http://${window.location.hostname}:8000`;
}

export async function fetchDevices(): Promise<DeviceInfo[]> {
  const res = await fetch(`${getApiBase()}/api/devices`);
  if (!res.ok) throw new Error(`GET /api/devices: ${res.status}`);
  return res.json();
}

export async function fetchSchema(deviceId: string): Promise<RegisterSchema> {
  const res = await fetch(`${getApiBase()}/api/devices/${deviceId}/schema`);
  if (!res.ok) throw new Error(`GET /api/devices/${deviceId}/schema: ${res.status}`);
  return res.json();
}

export async function postIniImport(
  file: File
): Promise<Record<string, number>> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBase()}/api/ini/import`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`POST /api/ini/import: ${res.status}`);
  const json = await res.json();
  return json.registers ?? json;
}

// ─── Register error info ─────────────────────────────────────────────────────

export interface RegisterError {
  errno: number;
  message: string;   // e.g. "ENOENT", "EIO"
  timestamp: number; // Date.now()
}

// ─── Store actions interface ──────────────────────────────────────────────────

interface AppActions {
  // Connection
  setWsConnected: (connected: boolean) => void;
  setWsUrl: (url: string) => void;

  // Navigation
  setSelectedView: (view: SelectedView) => void;
  setSelectedDeviceId: (id: string | null) => void;
  setSelectedPageIndex: (index: number) => void;

  // Devices — loaded from /api/devices
  setDevices: (devices: DeviceInfo[]) => void;
  addDevice: (device: DeviceInfo) => void;
  setSchema: (deviceId: string, schema: RegisterSchema) => void;
  setDevicesLoading: (loading: boolean) => void;
  setDevicesError: (error: string | null) => void;

  // Register values
  setRegisterValue: (deviceId: string, addr: number, value: number) => void;
  getRegisterValue: (deviceId: string, addr: number) => number;

  // Register errors — per-device, per-address, persisted to localStorage
  setRegisterError: (deviceId: string, addr: number, error: RegisterError | null) => void;
  getRegisterError: (deviceId: string, addr: number) => RegisterError | null;
  clearRegisterErrors: (deviceId?: string) => void;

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

  // Demo mode
  setDemoMode: (demo: boolean) => void;
}

// registerErrors["lms7002m_0"][0x0082] = { errno: -2, message: "ENOENT", timestamp: ... }
type RegisterErrorMap = Record<string, Record<number, RegisterError>>;

type FullStore = AppStore & AppActions & {
  devicesLoading: boolean;
  devicesError: string | null;
  demoMode: boolean;
  registerErrors: RegisterErrorMap;
};

export const useAppStore = create<FullStore>((set, get) => ({
  // ─── Initial State ──────────────────────────────────────────────────────
  wsConnected: false,
  wsUrl: (() => {
    try { return localStorage.getItem("usdr_ws_url") || "ws://localhost:8000/ws/pipe"; }
    catch { return "ws://localhost:8000/ws/pipe"; }
  })(),

  selectedView: "general",
  selectedDeviceId: null,
  selectedPageIndex: 0,

  // Start with demo data; replaced when backend connects
  devices: DEMO_DEVICES,
  schemas: {
    adf4002b_0: DEMO_SCHEMA_ADF4002B,
    lms7002m_0: DEMO_SCHEMA_LMS7002M,
  },

  devicesLoading: false,
  devicesError: null,
  demoMode: true,

  registerValues: {},
  // Load persisted error map from localStorage on startup
  registerErrors: loadErrorsFromStorage(),
  properties: DEMO_PROPERTIES,

  sensorPaths: DEMO_SENSOR_PATHS,
  sensorData: {},
  sensorPolling: false,

  ignoreUpdates: false,

  // Channel selection: A=0x0001, B=0x0002, Both=0x0003 (MAC register override)
  channelSelect: "A" as ChannelSelect,

  // ─── Actions ────────────────────────────────────────────────────────────

  setWsConnected: (connected) => {
    set({ wsConnected: connected });
    if (connected) {
      const state = get();
      if (state.demoMode) {
        state.setDevicesLoading(true);
        fetchDevices()
          .then((devices) => {
            get().setDevices(devices);
            get().setDemoMode(false);
            get().setDevicesError(null);
            if (devices.length > 0 && !get().selectedDeviceId) {
              get().setSelectedDeviceId(devices[0].id);
            }
          })
          .catch((err) => {
            get().setDevicesError(String(err));
          })
          .finally(() => {
            get().setDevicesLoading(false);
          });
      }
    }
  },

  setWsUrl: (url) => set({ wsUrl: url }),

  setSelectedView: (view) =>
    set({ selectedView: view, selectedPageIndex: 0 }),

  setSelectedDeviceId: (id) => {
    set({ selectedDeviceId: id, selectedPageIndex: 0 });
    if (id && !get().schemas[id]) {
      fetchSchema(id)
        .then((schema) => get().setSchema(id, schema))
        .catch((err) => console.warn(`Schema load failed for ${id}:`, err));
    }
  },

  setSelectedPageIndex: (index) => set({ selectedPageIndex: index }),

  setDevices: (devices) => set({ devices }),

  addDevice: (device) =>
    set((state) => {
      if (state.devices.find((d) => d.id === device.id)) return state;
      return { devices: [...state.devices, device] };
    }),

  setDevicesLoading: (loading) => set({ devicesLoading: loading }),
  setDevicesError: (error) => set({ devicesError: error }),
  setDemoMode: (demo) => set({ demoMode: demo }),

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

  setRegisterError: (deviceId, addr, error) =>
    set((state) => {
      const deviceErrors = { ...(state.registerErrors[deviceId] || {}) };
      if (error === null) {
        delete deviceErrors[addr];
      } else {
        deviceErrors[addr] = error;
      }
      const newErrors: RegisterErrorMap = {
        ...state.registerErrors,
        [deviceId]: deviceErrors,
      };
      // Persist to localStorage immediately
      saveErrorsToStorage(newErrors);
      return { registerErrors: newErrors };
    }),

  getRegisterError: (deviceId, addr) => {
    const state = get();
    return state.registerErrors[deviceId]?.[addr] ?? null;
  },

  clearRegisterErrors: (deviceId) => {
    set((state) => {
      let newErrors: RegisterErrorMap;
      if (deviceId) {
        newErrors = { ...state.registerErrors };
        delete newErrors[deviceId];
      } else {
        newErrors = {};
      }
      saveErrorsToStorage(newErrors);
      return { registerErrors: newErrors };
    });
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

  setChannelSelect: (ch) => set({ channelSelect: ch }),
}));
