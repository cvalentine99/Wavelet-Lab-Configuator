// ─── ArchitectureOverview — uSDR Web Control Panel ──────────────────────────
// Signal Lab Design System | System architecture diagram and blueprint reference

import {
  Monitor,
  Server,
  Cpu,
  ArrowDown,
  ArrowRight,
  Globe,
  Zap,
  Database,
  Radio,
  Code2,
  FileCode,
  Layers,
} from "lucide-react";

function ArchBox({
  icon: Icon,
  title,
  items,
  color,
}: {
  icon: React.ElementType;
  title: string;
  items: string[];
  color: string;
}) {
  return (
    <div
      className="rounded-lg border p-3 flex-1"
      style={{ borderColor: color + "40", background: color + "08" }}
    >
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4" style={{ color }} />
        <span className="text-xs font-semibold text-slate-700">{title}</span>
      </div>
      <div className="space-y-1">
        {items.map((item) => (
          <div
            key={item}
            className="text-xs font-mono-data text-slate-500 bg-white/60 rounded px-2 py-0.5 border border-slate-100"
          >
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

function DataModelCard({
  title,
  fields,
}: {
  title: string;
  fields: { name: string; type: string; desc?: string }[];
}) {
  return (
    <div className="bg-white rounded-lg border border-border p-3">
      <div className="text-xs font-semibold text-sky-700 mb-2 font-mono-data">
        interface {title}
      </div>
      <div className="space-y-1">
        {fields.map((f) => (
          <div key={f.name} className="flex items-baseline gap-2">
            <span className="font-mono-data text-xs text-slate-700 shrink-0">
              {f.name}:
            </span>
            <span className="font-mono-data text-xs text-emerald-600 shrink-0">
              {f.type}
            </span>
            {f.desc && (
              <span className="text-xs text-slate-400 truncate">
                // {f.desc}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ArchitectureOverview() {
  return (
    <div className="flex-1 overflow-auto p-4 space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Radio className="w-5 h-5 text-sky-600" />
          uSDR Web Control Panel — Architecture
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          React 19 + Tailwind 4 + FastAPI + WebSocket + Unix Socket → Hardware
        </p>
      </div>

      {/* Architecture Diagram */}
      <div className="bg-white rounded-xl border border-border p-4">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-4 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" />
          System Architecture
        </div>

        {/* Browser layer */}
        <div className="border-2 border-sky-200 rounded-lg p-3 bg-sky-50/40 mb-2">
          <div className="text-xs font-semibold text-sky-700 mb-2 flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5" />
            Browser (React 19 + Tailwind 4)
          </div>
          <div className="flex gap-2">
            <ArchBox
              icon={Database}
              title="Device Sidebar"
              items={["DeviceList", "GeneralPropsItem", "SensorsItem"]}
              color="#0ea5e9"
            />
            <ArchBox
              icon={Code2}
              title="Register Editor"
              items={["PageTabs", "RegisterRow", "FieldControl"]}
              color="#8b5cf6"
            />
            <ArchBox
              icon={Zap}
              title="Sensor Charts"
              items={["uPlot", "SensorLegend", "RollingBuffer"]}
              color="#10b981"
            />
          </div>
          <div className="flex gap-4 mt-2 text-xs text-slate-500">
            <span className="font-mono-data bg-white px-2 py-0.5 rounded border border-slate-200">
              WebSocket Client
            </span>
            <span className="font-mono-data bg-white px-2 py-0.5 rounded border border-slate-200">
              REST Client (fetch)
            </span>
          </div>
        </div>

        {/* Arrows */}
        <div className="flex items-center justify-center gap-8 py-1 text-xs text-slate-400">
          <div className="flex flex-col items-center gap-0.5">
            <ArrowDown className="w-4 h-4" />
            <span className="font-mono-data">ws://host/ws/pipe</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <ArrowDown className="w-4 h-4" />
            <span className="font-mono-data">http://host/api/</span>
          </div>
        </div>

        {/* Backend layer */}
        <div className="border-2 border-slate-200 rounded-lg p-3 bg-slate-50/40 mb-2">
          <div className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5" />
            FastAPI Backend (Uvicorn)
          </div>
          <div className="flex gap-2">
            <ArchBox
              icon={Globe}
              title="WS Handler"
              items={["pipe proxy", "subscribe", "sensor polling"]}
              color="#64748b"
            />
            <ArchBox
              icon={FileCode}
              title="REST Routes"
              items={["/api/devices", "/api/schema", "/api/ini"]}
              color="#64748b"
            />
            <ArchBox
              icon={Database}
              title="Static Files"
              items={["built SPA", "YAML schemas", "config"]}
              color="#64748b"
            />
          </div>
        </div>

        {/* Arrow */}
        <div className="flex items-center justify-center py-1 text-xs text-slate-400">
          <div className="flex flex-col items-center gap-0.5">
            <ArrowDown className="w-4 h-4" />
            <span className="font-mono-data">usdr_debug_pipe (Unix Domain Socket)</span>
          </div>
        </div>

        {/* Hardware layer */}
        <div className="border-2 border-amber-200 rounded-lg p-3 bg-amber-50/30">
          <div className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" />
            usdr hardware daemon (USDR_DEBUG=1) — Wavelet Lab xMASS SDR
          </div>
        </div>
      </div>

      {/* Data Models */}
      <div>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5" />
          TypeScript Data Models
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <DataModelCard
            title="DeviceInfo"
            fields={[
              { name: "id", type: "string", desc: "lms7002m_0" },
              { name: "name", type: "string", desc: "LMS7002M" },
              { name: "busType", type: '"spi"|"i2c"|"virtual"' },
              { name: "addrWidth", type: "number", desc: "bits" },
              { name: "dataWidth", type: "number", desc: "bits" },
              { name: "wrMask", type: "number", desc: "0x80000000" },
            ]}
          />
          <DataModelCard
            title="Field"
            fields={[
              { name: "name", type: "string" },
              { name: "bitsHigh", type: "number" },
              { name: "bitsLow", type: "number" },
              { name: "bitsList", type: "number[]" },
              { name: "mask", type: "number" },
              { name: "options", type: "FieldOption[]|null" },
              { name: "isNonContiguous", type: "boolean" },
            ]}
          />
          <DataModelCard
            title="WsClientMessage"
            fields={[
              { name: "type", type: '"ls"', desc: "list paths" },
              { name: "type", type: '"get"', desc: "read value" },
              { name: "type", type: '"set"', desc: "write value" },
              { name: "type", type: '"setget"', desc: "write+read" },
              { name: "type", type: '"subscribe"', desc: "sensor poll" },
              { name: "type", type: '"unsubscribe"' },
            ]}
          />
        </div>
      </div>

      {/* Bitfield Protocol */}
      <div className="bg-white rounded-xl border border-border p-4">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5" />
          Register R/W Protocol (64-bit packed value)
        </div>
        <div className="font-mono-data text-xs space-y-2 text-slate-600">
          <div className="bg-slate-50 rounded p-3 border border-slate-200">
            <div className="text-slate-400 mb-1">
              // LMS7002M: addr_width=16, data_width=16, wr_mask=0x80000000
            </div>
            <div>
              <span className="text-sky-600">WRITE</span> reg 0x0082 = 0x00AB:
            </div>
            <div className="pl-4 text-slate-500">
              packed = (0x0082 &lt;&lt; 16) | 0x00AB = 0x008200AB
            </div>
            <div className="pl-4 text-slate-500">
              packed |= 0x80000000 → <span className="text-emerald-600">0x808200AB</span>
            </div>
            <div className="pl-4">
              → SETU64 <span className="text-amber-600">"00000000808200ab"</span>
            </div>
          </div>
          <div className="bg-slate-50 rounded p-3 border border-slate-200">
            <div>
              <span className="text-sky-600">READ</span> reg 0x0082:
            </div>
            <div className="pl-4 text-slate-500">
              packed = (0x0082 &lt;&lt; 16) | 0xFFFF = 0x0082FFFF
            </div>
            <div className="pl-4">
              → SETGET <span className="text-amber-600">"000000000082ffff"</span>
            </div>
            <div className="pl-4 text-slate-500">
              response & 0xFFFF = register contents
            </div>
          </div>
        </div>
      </div>

      {/* Supported Chips */}
      <div className="bg-white rounded-xl border border-border p-4">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
          Supported Chip Definitions
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-2 py-1.5 text-slate-500 font-semibold">Chip</th>
                <th className="text-left px-2 py-1.5 text-slate-500 font-semibold">Bus</th>
                <th className="text-left px-2 py-1.5 text-slate-500 font-semibold">Addr/Data</th>
                <th className="text-left px-2 py-1.5 text-slate-500 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["LMS7002M", "SPI", "16/16", "Main RFIC (~20 pages)"],
                ["LMS6002D", "SPI", "8/8", "Older RFIC"],
                ["LMS8001", "SPI", "16/16", "External mixer"],
                ["LMK04832", "SPI", "16/8", "Clock generator"],
                ["LMK05318", "SPI", "16/8", "Precision clock"],
                ["ADF4002B", "SPI", "8/24", "Phase detector/PLL"],
                ["SI5332", "I2C", "8/8", "Clock multiplier"],
                ["DAC80501", "SPI", "8/16", "DAC"],
                ["TCA6424A", "I2C", "8/8", "GPIO expander"],
                ["TPS6381X", "I2C", "8/8", "Power supply"],
              ].map(([chip, bus, width, desc]) => (
                <tr key={chip} className="border-b border-border/40 hover:bg-slate-50">
                  <td className="px-2 py-1.5 font-mono-data font-semibold text-slate-700">
                    {chip}
                  </td>
                  <td className="px-2 py-1.5">
                    {bus === "SPI" ? (
                      <span className="badge-spi">{bus}</span>
                    ) : (
                      <span className="badge-i2c">{bus}</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5 font-mono-data text-slate-500">
                    {width}
                  </td>
                  <td className="px-2 py-1.5 text-slate-500">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* NPM Dependencies */}
      <div className="bg-white rounded-xl border border-border p-4">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
          NPM Dependencies
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {[
            ["react", "^19.0.0", "UI framework"],
            ["uplot", "^1.6.31", "Time-series charts"],
            ["zustand", "^5.0.0", "State management"],
            ["reconnecting-websocket", "^4.4.0", "Auto-reconnect WS"],
            ["tailwindcss", "^4.0.0", "Styling"],
            ["vite", "^6.0.0", "Build tool"],
          ].map(([pkg, ver, desc]) => (
            <div
              key={pkg}
              className="bg-slate-50 rounded border border-slate-200 px-2 py-1.5"
            >
              <div className="font-mono-data text-xs font-semibold text-slate-700">
                {pkg}
              </div>
              <div className="font-mono-data text-xs text-sky-600">{ver}</div>
              <div className="text-xs text-slate-400">{desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
