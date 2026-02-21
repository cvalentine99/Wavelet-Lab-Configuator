// ─── WebSocket Client Hook — uSDR Web Control Panel ─────────────────────────
// Signal Lab Design System
// Confirmed backend protocol (from live hardware tests):
//   Client → {"type":"setget","path":"/debug/hw/lms7002m/0/reg","value":"00000000808200ab"}
//   Server → {"type":"value","path":"...","value":"000000000082ab12","ok":true}
//   Server → {"type":"error","path":"...","errno":-2,"message":"ENOENT"}
//   Server → {"type":"sensor","data":{"/dm/sensor/temp":8416,"/dm/sensor/freqpps":0}}
//   Server → {"type":"ls","pattern":"...","count":N,"paths":[...]}
//   Server → {"type":"disconnected","reason":"..."}
//
// Sensor scaling (confirmed from live test):
//   /dm/sensor/temp   → raw integer ÷ 256.0 = Celsius  (raw 8416 → 32.9°C)
//   /dm/sensor/freqpps → raw integer = Hz directly (no scaling)

import { useEffect, useRef, useCallback } from "react";
import ReconnectingWebSocket from "reconnecting-websocket";
import { useAppStore } from "@/store/useAppStore";
import type { WsClientMessage, WsServerMessage } from "@/types";
import { unpackResponseData } from "@/lib/bitfield";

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

// Module-level singleton for use outside React components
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
// Confirmed from backend:
//   temp: raw ÷ 256.0 → Celsius
//   freqpps: raw = Hz (no scaling)
//   All others: raw (no scaling until confirmed otherwise)

function scaleSensorValue(path: string, rawValue: number): number {
  if (path.includes("/temp")) {
    return rawValue / 256.0;
  }
  // freqpps and all other sensors: direct value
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

  // Promise-based get (read register)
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

  // Promise-based set (write register, wait for value echo)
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

  // Promise-based setget (write then read back — primary register operation)
  // Backend: {"type":"setget","path":"...","value":"00000000808200ab"}
  // Response: {"type":"value","path":"...","value":"000000000082ab12","ok":true}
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

  // Promise-based ls (path discovery)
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

    ws.addEventListener("open", () => {
      store.setWsConnected(true);
    });

    ws.addEventListener("close", () => {
      store.setWsConnected(false);
      // Reject all pending requests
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
            // Response to get/set/setget
            // value is always a 16-char zero-padded hex string (full 64-bit)
            // Frontend must mask to dataWidth bits: parseInt(value, 16) & 0xFFFF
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
            // Also update property if it's a /dm/ path
            if (msg.path.startsWith("/dm/") || msg.path.startsWith("/ll/")) {
              const numValue = parseInt(msg.value.slice(-16), 16);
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
            // Common: -2 ENOENT, -22 EINVAL, -5 EIO
            const pending = pendingRequests.get(msg.path);
            if (pending) {
              clearTimeout(pending.timeout);
              pendingRequests.delete(msg.path);
              pending.reject(
                new Error(`${msg.message} (errno ${msg.errno})`)
              );
            }
            // Update property status
            store.updateProperty(msg.path, {
              status: "error",
              error: `${msg.message} (${msg.errno})`,
            });
            break;
          }

          case "sensor": {
            // Server-pushed batch update after subscribe
            // {"type":"sensor","data":{"/dm/sensor/temp":8416,"/dm/sensor/freqpps":0}}
            // Values are raw integers — apply per-path scaling
            for (const [path, rawValue] of Object.entries(msg.data)) {
              const displayValue = scaleSensorValue(path, rawValue);
              store.appendSensorData(path, displayValue);
            }
            break;
          }

          case "ls": {
            // {"type":"ls","pattern":"...","count":N,"paths":[...]}
            const lsCb = pendingLs.get(msg.pattern);
            if (lsCb) {
              clearTimeout(lsCb.timeout);
              pendingLs.delete(msg.pattern);
              lsCb.resolve(msg.paths);
            }
            // If it's a sensor path discovery, update sensor paths
            if (msg.pattern?.includes("sensor")) {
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

// Re-export unpackResponseData for use in components
export { unpackResponseData };
