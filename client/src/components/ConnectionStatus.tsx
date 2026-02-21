// ─── ConnectionStatus — uSDR Web Control Panel ──────────────────────────────
// Signal Lab Design System | Top bar: connected/disconnected indicator
// IBM Plex Sans | Cyan accent for connected state
// Confirmed backend: ws://host:8000/ws/pipe | REST: http://host:8000/api/*

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { Wifi, WifiOff, Settings2, Radio } from "lucide-react";
import { toast } from "sonner";

export function ConnectionStatus() {
  const { wsConnected, wsUrl, setWsUrl } = useAppStore();
  const [editing, setEditing] = useState(false);
  const [urlInput, setUrlInput] = useState(wsUrl);

  const handleSave = () => {
    const trimmed = urlInput.trim();
    if (!trimmed.startsWith("ws://") && !trimmed.startsWith("wss://")) {
      toast.error("URL must start with ws:// or wss://");
      return;
    }
    // Persist WS URL
    localStorage.setItem("usdr_ws_url", trimmed);
    // Derive and persist REST API base from same host
    try {
      const u = new URL(trimmed.replace(/^ws/, "http"));
      const apiBase = `${u.protocol}//${u.hostname}:${u.port || "8000"}`;
      localStorage.setItem("usdr_api_base", apiBase);
    } catch {}
    setWsUrl(trimmed);
    setEditing(false);
    toast.info(`Reconnecting to ${trimmed}…`);
    // Reload to re-establish WebSocket with new URL
    setTimeout(() => window.location.reload(), 200);
  };

  return (
    <div className="h-10 flex items-center justify-between px-4 border-b border-border/60 bg-white/80 backdrop-blur-sm shrink-0">
      {/* Left: Branding */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <Radio className="w-4 h-4 text-sky-600" />
          <span className="text-sm font-semibold text-slate-800 tracking-tight">
            Wavelet Lab
          </span>
          <span className="text-slate-300 text-xs mx-1">|</span>
          <span className="text-xs text-slate-500 font-medium">
            uSDR Web Control Panel
          </span>
        </div>
      </div>

      {/* Right: Connection status + URL */}
      <div className="flex items-center gap-3">
        {editing ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSave();
                if (e.key === "Escape") setEditing(false);
              }}
              placeholder="ws://localhost:8000/ws/pipe"
              className="text-xs font-mono-data border border-border rounded px-2 py-1 w-72 bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
              autoFocus
            />
            <button
              onClick={handleSave}
              className="text-xs px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 transition-colors"
            >
              Connect
            </button>
            <button
              onClick={() => setEditing(false)}
              className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <button
              onClick={() => { setUrlInput(wsUrl); setEditing(true); }}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors group"
              title="Configure WebSocket URL (ws://host:8000/ws/pipe)"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="font-mono-data hidden sm:block">{wsUrl}</span>
            </button>
          </>
        )}

        {/* Connection indicator */}
        <div className="flex items-center gap-1.5">
          {wsConnected ? (
            <>
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 pulse-connected"
                aria-label="Connected"
              />
              <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-xs text-emerald-600 font-medium">
                Connected
              </span>
            </>
          ) : (
            <>
              <span
                className="w-2 h-2 rounded-full bg-slate-300"
                aria-label="Disconnected"
              />
              <WifiOff className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs text-slate-400 font-medium">
                Disconnected
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
