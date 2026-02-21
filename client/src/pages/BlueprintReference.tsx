// ─── BlueprintReference — uSDR Web Control Panel ────────────────────────────
// Signal Lab Design System | Full blueprint documentation viewer

import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code2,
  FileText,
  Cpu,
  Zap,
  Database,
  Activity,
  Settings,
  Package,
  GitBranch,
  List,
} from "lucide-react";

interface Section {
  id: number;
  title: string;
  icon: React.ElementType;
  content: React.ReactNode;
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono-data overflow-x-auto border border-slate-700 leading-relaxed">
      {children}
    </pre>
  );
}

function SectionCard({
  section,
}: {
  section: Section;
}) {
  const [open, setOpen] = useState(false);
  const Icon = section.icon;

  return (
    <div className="bg-white rounded-xl border border-border overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="w-7 h-7 rounded-md bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-sky-600" />
        </div>
        <div className="flex-1">
          <span className="text-xs font-semibold text-slate-500 mr-2">
            §{section.id}
          </span>
          <span className="text-sm font-semibold text-slate-800">
            {section.title}
          </span>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400" />
        )}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-border/60 pt-3 space-y-3">
          {section.content}
        </div>
      )}
    </div>
  );
}

const SECTIONS: Section[] = [
  {
    id: 1,
    title: "Architecture Diagram",
    icon: GitBranch,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          React ↔ WebSocket ↔ FastAPI ↔ Unix socket ↔ hardware
        </p>
        <CodeBlock>{`Browser (React 19 + Tailwind 4)
  ├── Device Sidebar
  ├── Register Editor
  └── Sensor Charts (uPlot)
        ↕ ws://host/ws/pipe
        ↕ http://host/api/
FastAPI Backend (Uvicorn)
  ├── WS Handler (pipe proxy)
  ├── REST Routes (schemas, config)
  └── Static Files (built SPA)
        ↕ usdr_debug_pipe (Unix Domain Socket)
usdr hardware daemon (USDR_DEBUG=1)`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 2,
    title: "TypeScript Interfaces",
    icon: Code2,
    content: (
      <div className="space-y-3">
        <p className="text-xs text-slate-600">
          Every data model: devices, register schemas, pages, fields, field options, sensor data, WebSocket message types.
        </p>
        <CodeBlock>{`interface DeviceInfo {
  id: string;           // "lms7002m_0"
  name: string;         // "LMS7002M"
  busType: "spi" | "i2c" | "virtual";
  addrWidth: number;    // bits (e.g. 16)
  dataWidth: number;    // bits (e.g. 16)
  wrMask: number;       // 0x80000000
}

interface Field {
  name: string;
  bitsHigh: number;
  bitsLow: number;
  bitsList: number[];   // [15,14,13] or [21,3]
  mask: number;
  options: FieldOption[] | null;
  isNonContiguous: boolean;
}

type WsClientMessage =
  | { type: "ls";       pattern: string }
  | { type: "get";      path: string }
  | { type: "set";      path: string; value: string }
  | { type: "setget";   path: string; value: string }
  | { type: "subscribe";   paths: string[]; intervalMs: number }
  | { type: "unsubscribe"; paths: string[] };`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 3,
    title: "REST + WebSocket API Contract",
    icon: Database,
    content: (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {[
            ["GET /api/devices", "→ DeviceInfo[]"],
            ["GET /api/devices/:id/schema", "→ RegisterSchema"],
            ["GET /api/properties", "→ { paths: string[] }"],
            ["GET /api/sensors", "→ { paths: string[] }"],
            ["POST /api/ini/export", "→ .ini file download"],
            ["POST /api/ini/import", "→ Record<addr, value>"],
          ].map(([endpoint, resp]) => (
            <div key={endpoint} className="bg-slate-50 rounded border border-slate-200 px-2 py-1.5">
              <div className="font-mono-data text-xs text-sky-700">{endpoint}</div>
              <div className="font-mono-data text-xs text-slate-400">{resp}</div>
            </div>
          ))}
        </div>
        <CodeBlock>{`// WebSocket: ws://host/ws/pipe
// Single persistent connection, JSON messages

// Subscribe to sensors
{ type: "subscribe", paths: ["/dm/sensor/temp"], intervalMs: 1000 }

// Sensor response
{ type: "sensor", data: { "/dm/sensor/temp": 33792 } }`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 4,
    title: "Component Tree",
    icon: GitBranch,
    content: (
      <CodeBlock>{`<App>
├── <ConnectionStatus />        # top bar
├── <Sidebar>
│   ├── <DeviceList />
│   │   └── <DeviceItem />
│   ├── <GeneralPropsItem />
│   └── <SensorsItem />
└── <MainPanel>
    ├── [device] <RegisterEditor>
    │   ├── <Toolbar>
    │   ├── <PageTabs />
    │   └── <RegisterPage>
    │       └── <RegisterRow />
    │           ├── <AddressCell />
    │           ├── <RawValueLCD />
    │           └── <FieldControl />
    │               ├── <FieldDropdown />
    │               ├── <FieldCheckbox />
    │               └── <FieldSpinbox />
    ├── [general] <GeneralProperties>
    │   └── <PropertyRow />
    └── [sensors] <SensorDashboard>
        ├── <SensorChart />  (uPlot)
        └── <SensorLegend />`}</CodeBlock>
    ),
  },
  {
    id: 5,
    title: "Page Specifications",
    icon: FileText,
    content: (
      <div className="space-y-3">
        <p className="text-xs text-slate-600 font-semibold">Register Editor</p>
        <CodeBlock>{`┌──────────────────────────────────────────────────┐
│ [LMS7002M] [Save INI] [Load INI] [Refresh]       │
│──────────────────────────────────────────────────│
│ [AFE] [CGEN] [LDO] [Top] ...                     │
│──────────────────────────────────────────────────│
│ 0x0082 │ 0x0082 │ 0x1234 │ ISEL_DAC_AFE [▼ 5] │
│        │        │        │ MODE_INTERL  [▼ 2ADCS]│
│ 0x0083 │ 0x0083 │ 0x0000 │ MUX_AFE_2   [▼ MUXOFF]│
└──────────────────────────────────────────────────┘`}</CodeBlock>
        <p className="text-xs text-slate-600 font-semibold">Sensor Dashboard</p>
        <CodeBlock>{`┌──────────────────────────────────────────────────┐
│ SENSORS  [Start] [Stop] [Clear]                  │
│──────────────────────────────────────────────────│
│  ╱╲    ╱╲                                        │
│╱    ╚╱    ╲      ╱╲                              │
│              ╲  ╱    ╲  ╱                        │
│ Time (sec) →                                     │
│──────────────────────────────────────────────────│
│ ● temp     33.2°C    ● freqpps  10000000         │
└──────────────────────────────────────────────────┘`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 6,
    title: "Bitfield Logic in TypeScript",
    icon: Zap,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          extractField(), insertField(), combineUnits(), splitUnits() — the critical register ↔ field conversion code.
        </p>
        <CodeBlock>{`// Extract field value from combined register value
function extractField(field: Field, combinedValue: number): number {
  if (field.isNonContiguous) {
    let result = 0;
    for (let i = 0; i < field.bitsList.length; i++) {
      const bit = (combinedValue >> field.bitsList[i]) & 1;
      result |= bit << (field.bitsList.length - 1 - i);
    }
    return result;
  }
  return (combinedValue & field.mask) >> field.bitsLow;
}

// Insert field value back into combined register value
function insertField(field, combinedValue, fieldValue) {
  if (field.isNonContiguous) {
    let result = combinedValue;
    for (let i = 0; i < field.bitsList.length; i++) {
      result &= ~(1 << field.bitsList[i]);
      const bit = (fieldValue >> (field.bitsList.length - 1 - i)) & 1;
      result |= bit << field.bitsList[i];
    }
    return result;
  }
  return (combinedValue & ~field.mask) | ((fieldValue << field.bitsLow) & field.mask);
}`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 7,
    title: "Register R/W Protocol",
    icon: Cpu,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          Address + data + masks packed into 64-bit values for the debug pipe.
        </p>
        <CodeBlock>{`// 64-bit packed format:
// [wr/rd mask bits][address (addr_width)][data (data_width)]

// WRITE reg 0x0082 = 0x00AB (LMS7002M):
packed = (0x0082 << 16) | 0x00AB  // = 0x008200AB
packed |= 0x80000000 (wr_mask)    // = 0x808200AB
→ "00000000808200ab"

// READ reg 0x0082:
packed = (0x0082 << 16) | 0xFFFF  // = 0x0082FFFF
→ SETGET "000000000082ffff"
→ response & 0xFFFF = register contents`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 8,
    title: "YAML Schema Reference",
    icon: FileText,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          ADF4002B (simple) and LMS7002M (complex) chip definitions.
        </p>
        <CodeBlock>{`# ADF4002B — simple chip (4 registers)
name: ADF4002B
bus:
  type: SPI
  wr_mask: 0x80000000
  usdr_path: /debug/hw/adf4002b/0/reg
addr_width: 8
data_width: 24

pages:
  - name: Top
    regs:
      - addr: 0x02
        name: REG2
        fields:
          - bits: "21,3"     # ← non-contiguous!
            name: PDN
            opts:
              0b00: Normal
              0b01: Async PD
          - bits: "6:4"
            name: MUXOUT
            opts:
              <<: *muxcontrol-opts  # ← YAML anchor`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 9,
    title: "State Management",
    icon: Database,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          Zustand store shape + the critical ignoreUpdates flag pattern.
        </p>
        <CodeBlock>{`interface AppStore {
  wsConnected: boolean;
  selectedView: "device" | "general" | "sensors";
  selectedDeviceId: string | null;
  devices: DeviceInfo[];
  schemas: Record<string, RegisterSchema>;
  registerValues: Record<string, Record<number, number>>;
  properties: DeviceProperty[];
  sensorData: Record<string, SensorDataPoint[]>;
  ignoreUpdates: boolean;  // ← CRITICAL: prevents write-back loops
}

// Usage during register reads:
async function refreshPage(deviceId, pageIndex) {
  store.setIgnoreUpdates(true);  // ← prevent onChange → write
  try {
    for (const reg of page.registers) {
      const value = await readRegister(deviceId, reg);
      store.setRegisterValue(deviceId, reg.addrLow, value);
    }
  } finally {
    store.setIgnoreUpdates(false);  // ← always restore
  }
}`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 10,
    title: "Real-Time Patterns",
    icon: Activity,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          Sensor polling, rolling buffer (7200 points), uPlot integration.
        </p>
        <CodeBlock>{`// Subscribe to sensor polling
ws.send({ type: "subscribe", paths: sensorPaths, intervalMs: 1000 });

// Handle incoming sensor data
if (msg.type === "sensor") {
  for (const [path, rawValue] of Object.entries(msg.data)) {
    const displayValue = rawValue / 256.0;  // ← Y-axis scaling
    appendSensorData(path, displayValue);
  }
}

// Rolling buffer (7200 points = 2 hours at 1s interval)
const MAX_POINTS = 7200;
function appendSensorData(path, value) {
  const data = [...store.sensorData[path] || []];
  data.push({ time: data.length, value });
  if (data.length > MAX_POINTS) data.shift();  // drop oldest
  store.setSensorData(path, data);
}`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 11,
    title: "INI Import/Export",
    icon: FileText,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          File format, 10ms write delay requirement.
        </p>
        <CodeBlock>{`# Export format
[lms7002m_0_registers]
0x0082=0x00ab
0x0084=0x0012
0x0086=0x1234

# Import with 10ms delay between writes (hardware requirement)
async function importRegisters(registers) {
  for (const [addrHex, value] of Object.entries(registers)) {
    await writeRegister(deviceId, parseInt(addrHex), value);
    await sleep(10);  // ← 10ms hardware requirement!
  }
}`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 12,
    title: "Full Parameter Map",
    icon: List,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          All 111+ device paths with types, units, descriptions.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-2 py-1 text-slate-500 font-semibold">Path</th>
                <th className="text-left px-2 py-1 text-slate-500 font-semibold">Unit</th>
                <th className="text-left px-2 py-1 text-slate-500 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["/dm/sdr/0/rx/freqency", "Hz", "RX center frequency (note typo)"],
                ["/dm/sdr/0/tx/freqency", "Hz", "TX center frequency"],
                ["/dm/sdr/0/rx/bandwidth", "Hz", "RX filter bandwidth"],
                ["/dm/sdr/0/rx/gain", "dB", "Overall RX gain"],
                ["/dm/sdr/0/rx/gain/lna", "dB", "RX LNA gain (0-30)"],
                ["/dm/sdr/0/rx/gain/vga", "dB", "RX VGA gain (0-12)"],
                ["/dm/sdr/0/rx/gain/pga", "dB", "RX PGA gain (-12 to 19)"],
                ["/dm/sdr/0/calibrate", "-", "Trigger calibration (BLOCKING)"],
                ["/dm/sdr/refclk/frequency", "Hz", "Reference clock frequency"],
                ["/dm/sensor/temp", "°C", "Board temperature (raw/256.0)"],
                ["/dm/sensor/freqpps", "Hz", "1PPS frequency"],
                ["/dm/revision", "-", "Hardware revision"],
              ].map(([path, unit, desc]) => (
                <tr key={path} className="border-b border-border/40 hover:bg-slate-50">
                  <td className="px-2 py-1 font-mono-data text-sky-700">{path}</td>
                  <td className="px-2 py-1 font-mono-data text-slate-500">{unit}</td>
                  <td className="px-2 py-1 text-slate-500">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: 13,
    title: "Tailwind 4 Classes",
    icon: Settings,
    content: (
      <div className="space-y-2">
        <CodeBlock>{`// Sidebar
"w-64 bg-gray-900 text-gray-100 overflow-y-auto"

// Active sidebar item
"bg-blue-600/20 border-l-2 border-blue-500"

// Register table
"font-mono text-sm"

// LCD display
"bg-gray-950 text-green-400 font-mono px-2 py-1 rounded border border-gray-700"

// Field labels
"text-xs text-gray-400 text-right"

// Dropdowns
"bg-gray-800 text-gray-100 border-gray-600 rounded text-sm"

// Status OK / FAIL
"text-green-400" / "text-red-400"

// Tab active / inactive
"border-b-2 border-blue-500 text-white" / "text-gray-400 hover:text-gray-200"`}</CodeBlock>
      </div>
    ),
  },
  {
    id: 14,
    title: "NPM Dependencies",
    icon: Package,
    content: (
      <CodeBlock>{`{
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "uplot": "^1.6.31",
    "reconnecting-websocket": "^4.4.0",
    "zustand": "^5.0.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.0.0",
    "vite": "^6.0.0",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0",
    "typescript": "^5.7.0"
  }
}`}</CodeBlock>
    ),
  },
  {
    id: 15,
    title: "Suggested Build Order",
    icon: GitBranch,
    content: (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">
          Start simple, build up complexity.
        </p>
        <div className="space-y-2">
          {[
            ["1", "General Properties", "Simplest — just GET/SET with text fields"],
            ["2", "Register Editor", "Most complex — bitfield logic, page tabs"],
            ["3", "Sensor Dashboard", "uPlot integration, rolling buffer"],
            ["4", "Sidebar + Routing", "Once pages work independently"],
          ].map(([step, title, desc]) => (
            <div key={step} className="flex items-start gap-3 bg-slate-50 rounded border border-slate-200 px-3 py-2">
              <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {step}
              </span>
              <div>
                <div className="text-xs font-semibold text-slate-700">{title}</div>
                <div className="text-xs text-slate-400">{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },
];

export function BlueprintReference() {
  return (
    <div className="flex-1 overflow-auto p-4 space-y-3">
      <div className="flex items-center gap-2 mb-4">
        <BookOpen className="w-5 h-5 text-sky-600" />
        <h1 className="text-lg font-bold text-slate-800">
          Frontend Blueprint Reference
        </h1>
        <span className="text-xs text-slate-400">
          — 15 sections covering the complete implementation guide
        </span>
      </div>

      {SECTIONS.map((section) => (
        <SectionCard key={section.id} section={section} />
      ))}
    </div>
  );
}
