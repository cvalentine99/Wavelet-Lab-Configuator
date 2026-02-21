// ─── WebSocket Client Hook — uSDR Web Control Panel ─────────────────────────
// Signal Lab Design System
// Confirmed backend protocol:
//   Client → {"type":"setget","path":"/debug/hw/lms7002m/0/reg","value":"00000000808200ab"}
//   Server → {"type":"value","path":"...","value":"000000000082ab12","ok":true}
//   Server → {"type":"error","path":"...","errno":-2,"message":"ENOENT"}
//   Server → {"type":"sensor","data":{"/dm/sensor/temp":8416,"/dm/sensor/freqpps":0}}
//   Server → {"type":"ls","pattern":"...","count":N,"paths":[...]}
//
// Sensor scaling (confirmed):
//   /dm/sensor/temp    → raw ÷ 256.0 = Celsius
//   /dm/sensor/freqpps → raw = Hz directly
//
// Auto-subscribe on connect:
//   1. Send ls /dm/sensor/* to discover actual sensor paths
//   2. Subscribe to discovered paths at 1000ms interval
//   3. If ls fails, fall back to default paths

import { useEffect, useRef, useCallback } from "react";
import ReconnectingWebSocket from "reconnecting-websocket";
import { useAppStore } from "@/store/useAppStore";
import type { WsClientMessage, WsServerMessage } from "@/types";
import { unpackResponseData } from "@/lib/bitfield";

// Default sensor paths if LS discovery fails
const DEFAULT_SENSOR_PATHS = ["/dm/sensor/temp", "/dm/sensor/freqpps"];
const SENSOR_INTERVAL_MS = 1000;

// Pending request callbacks: path → { resolve, reject }
type PendingCallback = {
  resolve: (value: string) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
};

// LS response callbacks: pattern → resolve
type LsCallback = {
  resolve: (paths: string[]) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
};

const pendingRequests = new Map<string, PendingCallback>();
const pendingLs = new Map<string, LsCallback>();

let _wsInstance: ReconnectingWebSocket | null = null;

export function getWsInstance() {
  return _wsInstance;
}

export function sendWsMessage(msg: WsClientMessage) {
  if (_wsInstance?.readyState === WebSocket.OPEN) {
    _wsInstance.send(JSON.stringify(msg));
  }
}

// ─── Sensor path scaling ─────────────────────────────────────────────────────

function scaleSensorValue(path: string, rawValue: number): number {
  if (path.includes("/temp")) {
    return rawValue / 256.0;
  }
  return rawValue;
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useWebSocket() {
  const wsRef = useRef<ReconnectingWebSocket | null>(null);
  const store = useAppStore();

  const send = useCallback((msg: WsClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const sendGet = useCallback(
    (path: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRequests.delete(path);
          reject(new Error(`Timeout reading ${path}`));
        }, 5000);
        pendingRequests.set(path, { resolve, reject, timeout });
        send({ type: "get", path });
      });
    },
    [send]
  );

  const sendSet = useCallback(
    (path: string, value: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRequests.delete(path);
          reject(new Error(`Timeout writing ${path}`));
        }, 5000);
        pendingRequests.set(path, {
          resolve: () => resolve(),
          reject,
          timeout,
        });
        send({ type: "set", path, value });
      });
    },
    [send]
  );

  const sendSetGet = useCallback(
    (path: string, value: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRequests.delete(path);
          reject(new Error(`Timeout on setget ${path}`));
        }, 5000);
        pendingRequests.set(path, { resolve, reject, timeout });
        send({ type: "setget", path, value });
      });
    },
    [send]
  );

  const sendLs = useCallback(
    (pattern: string): Promise<string[]> => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingLs.delete(pattern);
          reject(new Error(`Timeout on ls ${pattern}`));
        }, 5000);
        pendingLs.set(pattern, { resolve, reject, timeout });
        send({ type: "ls", pattern });
      });
    },
    [send]
  );

  useEffect(() => {
    const wsUrl = store.wsUrl;

    const ws = new ReconnectingWebSocket(wsUrl, [], {
      maxRetries: Infinity,
      reconnectionDelayGrowFactor: 1.3,
      minReconnectionDelay: 1000,
      maxReconnectionDelay: 10000,
    });

    wsRef.current = ws;
    _wsInstance = ws;

    // ─── Auto-subscribe sensors on connect ───────────────────────────────────
    // Step 1: LS /dm/sensor/* to find actual paths
    // Step 2: Subscribe to all found paths at 1s interval
    // Fallback: use DEFAULT_SENSOR_PATHS if LS fails or returns empty

    const autoSubscribeSensors = (wsSocket: ReconnectingWebSocket) => {
      const lsPattern = "/dm/sensor/*";
      const lsTimeout = setTimeout(() => {
        pendingLs.delete(lsPattern);
        // Fallback: subscribe to defaults
        subscribeToSensorPaths(wsSocket, DEFAULT_SENSOR_PATHS);
      }, 3000);

      pendingLs.set(lsPattern, {
        resolve: (paths) => {
          clearTimeout(lsTimeout);
          const sensorPaths = paths.length > 0 ? paths : DEFAULT_SENSOR_PATHS;
          useAppStore.getState().setSensorPaths(sensorPaths);
          subscribeToSensorPaths(wsSocket, sensorPaths);
        },
        reject: () => {
          clearTimeout(lsTimeout);
          subscribeToSensorPaths(wsSocket, DEFAULT_SENSOR_PATHS);
        },
        timeout: lsTimeout,
      });

      if (wsSocket.readyState === WebSocket.OPEN) {
        wsSocket.send(JSON.stringify({ type: "ls", pattern: lsPattern }));
      }
    };

    const subscribeToSensorPaths = (
      wsSocket: ReconnectingWebSocket,
      paths: string[]
    ) => {
      if (wsSocket.readyState === WebSocket.OPEN && paths.length > 0) {
        wsSocket.send(
          JSON.stringify({
            type: "subscribe",
            paths,
            intervalMs: SENSOR_INTERVAL_MS,
          })
        );
        useAppStore.getState().setSensorPolling(true);
      }
    };

    ws.addEventListener("open", () => {
      store.setWsConnected(true);
      // Auto-subscribe sensors immediately on connect
      autoSubscribeSensors(ws);
    });

    ws.addEventListener("close", () => {
      store.setWsConnected(false);
      useAppStore.getState().setSensorPolling(false);
      pendingRequests.forEach((cb, path) => {
        clearTimeout(cb.timeout);
        cb.reject(new Error("WebSocket disconnected"));
        pendingRequests.delete(path);
      });
      pendingLs.forEach((cb, pattern) => {
        clearTimeout(cb.timeout);
        cb.reject(new Error("WebSocket disconnected"));
        pendingLs.delete(pattern);
      });
    });

    ws.addEventListener("error", () => {
      store.setWsConnected(false);
    });

    ws.addEventListener("message", (event: MessageEvent) => {
      try {
        const msg: WsServerMessage = JSON.parse(event.data);

        switch (msg.type) {
          case "connected":
            store.setWsConnected(true);
            break;

          case "disconnected":
            store.setWsConnected(false);
            break;

          case "value": {
            const pending = pendingRequests.get(msg.path);
            if (pending) {
              clearTimeout(pending.timeout);
              pendingRequests.delete(msg.path);
              if (msg.ok) {
                pending.resolve(msg.value);
              } else {
                pending.reject(new Error("Value not ok"));
              }
            }
            // Update property if /dm/ or /ll/ path
            if (msg.path.startsWith("/dm/") || msg.path.startsWith("/ll/")) {
              const numValue = (parseInt(msg.value.slice(-8), 16) >>> 0);
              store.updateProperty(msg.path, {
                status: "ok",
                value: numValue,
                error: undefined,
              });
            }
            break;
          }

          case "error": {
            // {"type":"error","path":"...","errno":-2,"message":"ENOENT"}
            const pending = pendingRequests.get(msg.path);
            if (pending) {
              clearTimeout(pending.timeout);
              pendingRequests.delete(msg.path);
              pending.reject(
                new Error(`${msg.message} (errno ${msg.errno})`)
              );
            }
            // Update property status for /dm/ paths
            store.updateProperty(msg.path, {
              status: "error",
              error: `${msg.message} (${msg.errno})`,
            });
            break;
          }

          case "sensor": {
            for (const [path, rawValue] of Object.entries(msg.data)) {
              const displayValue = scaleSensorValue(path, rawValue);
              store.appendSensorData(path, displayValue);
            }
            break;
          }

          case "ls": {
            const lsCb = pendingLs.get(msg.pattern);
            if (lsCb) {
              clearTimeout(lsCb.timeout);
              pendingLs.delete(msg.pattern);
              lsCb.resolve(msg.paths);
            }
            // Also update sensor paths if this was a sensor LS
            if (msg.pattern?.includes("sensor") && msg.paths.length > 0) {
              store.setSensorPaths(msg.paths);
            }
            break;
          }
        }
      } catch (e) {
        console.error("WS parse error:", e);
      }
    });

    return () => {
      ws.close();
      wsRef.current = null;
      if (_wsInstance === ws) _wsInstance = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.wsUrl]);

  return {
    ws: wsRef,
    send,
    sendGet,
    sendSet,
    sendSetGet,
    sendLs,
    connected: store.wsConnected,
  };
}

export { unpackResponseData };
