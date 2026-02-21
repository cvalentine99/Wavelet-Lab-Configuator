// ─── WebSocket Client Hook — uSDR Web Control Panel ─────────────────────────
// Signal Lab Design System
// Reconnecting WebSocket with full message protocol support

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

const pendingRequests = new Map<string, PendingCallback>();

export function useWebSocket() {
  const wsRef = useRef<ReconnectingWebSocket | null>(null);
  const store = useAppStore();

  const send = useCallback((msg: WsClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  // Promise-based get/set
  const sendGet = useCallback(
    (path: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRequests.delete(path);
          reject(new Error("Timeout"));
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
          reject(new Error("Timeout"));
        }, 5000);

        // For set, we resolve immediately (fire and forget style)
        // unless we need confirmation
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
          reject(new Error("Timeout"));
        }, 5000);

        pendingRequests.set(path, { resolve, reject, timeout });
        send({ type: "setget", path, value });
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

    ws.addEventListener("open", () => {
      store.setWsConnected(true);
    });

    ws.addEventListener("close", () => {
      store.setWsConnected(false);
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
            break;
          }

          case "error": {
            const pending = pendingRequests.get(msg.path);
            if (pending) {
              clearTimeout(pending.timeout);
              pendingRequests.delete(msg.path);
              pending.reject(
                new Error(`${msg.message} (errno: ${msg.errno})`)
              );
            }
            // Update property status if it's a property path
            store.updateProperty(msg.path, {
              status: "error",
              error: `${msg.message} (${msg.errno})`,
            });
            break;
          }

          case "sensor": {
            for (const [path, rawValue] of Object.entries(msg.data)) {
              const displayValue = rawValue / 256.0;
              store.appendSensorData(path, displayValue);
            }
            break;
          }

          case "ls": {
            // Handle ls responses — update sensor paths if applicable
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.wsUrl]);

  return {
    ws: wsRef,
    send,
    sendGet,
    sendSet,
    sendSetGet,
    connected: store.wsConnected,
  };
}

// Export a module-level singleton for use outside React components
let _wsInstance: ReconnectingWebSocket | null = null;

export function getWsInstance() {
  return _wsInstance;
}

export function sendWsMessage(msg: WsClientMessage) {
  if (_wsInstance?.readyState === WebSocket.OPEN) {
    _wsInstance.send(JSON.stringify(msg));
  }
}
