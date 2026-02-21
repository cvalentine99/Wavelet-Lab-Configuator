// ─── uSDR Web Control Panel — TypeScript Data Models ───────────────────────
// Signal Lab Design System | IBM Plex Sans + JetBrains Mono

// ─── Device Discovery ───────────────────────────────────────────────────────

export interface DeviceInfo {
  id: string;                    // e.g. "lms7002m_0"
  name: string;                  // e.g. "LMS7002M"
  desc: string;                  // e.g. "RFIC"
  busType: "spi" | "i2c" | "virtual";
  busPath: string;               // e.g. "/debug/hw/lms7002m/0/reg"
  addrWidth: number;             // bits (e.g. 16)
  dataWidth: number;             // bits (e.g. 16)
  wrMask: number;                // e.g. 0x80000000
  rdMask: number;                // e.g. 0x80000000
}

// ─── Register Schema ────────────────────────────────────────────────────────

export interface RegisterSchema {
  device: DeviceInfo;
  pages: Page[];
  enums: Record<string, EnumDef>;
}

export interface Page {
  name: string;                  // e.g. "AFE", "CGEN", "Top"
  registers: Register[];
  pageSetup?: { addr: number; value: number }[] | null;  // pre-read setup writes (e.g. MAC channel select)
}

export interface Register {
  addr: number;                  // resolved start address
  addrLow: number;               // low address (for multi-reg)
  name: string;                  // e.g. "0x0082" or "ENABLE"
  desc?: string;
  unitCount: number;             // how many data-width units this spans
  bigEndian: boolean;            // byte order for multi-reg
  fields: Field[];
}

export interface Field {
  name: string;                  // e.g. "ISEL_DAC_AFE"
  desc?: string;
  bitsHigh: number;              // highest bit index
  bitsLow: number;               // lowest bit index
  bitsList: number[];            // explicit bit positions
  mask: number;                  // computed bitmask
  maxValue: number;              // (1 << numBits) - 1
  options: FieldOption[] | null; // null = no enum
  isNonContiguous: boolean;      // bits like "21,3"
}

export interface FieldOption {
  value: number;
  label: string;
}

export interface EnumDef {
  [value: number]: string;
}

// ─── Register Values (runtime) ──────────────────────────────────────────────

export interface RegisterValue {
  addr: number;
  rawValues: number[];           // one per unit
  combinedValue: number;         // all units merged
  fields: FieldValue[];
}

export interface FieldValue {
  fieldName: string;
  value: number;
  enumLabel?: string;
}

// ─── General Properties ─────────────────────────────────────────────────────

export interface DeviceProperty {
  path: string;                  // e.g. "/dm/sdr/0/rx/freqency"
  value?: number;
  status: "idle" | "loading" | "ok" | "error";
  error?: string;
  unit?: string;
  description?: string;
}

// ─── Sensors ────────────────────────────────────────────────────────────────

export interface SensorConfig {
  path: string;
  name: string;
  color: string;
}

export interface SensorDataPoint {
  time: number;                  // seconds since start
  value: number;                 // raw / 256.0
}

// ─── WebSocket Messages ─────────────────────────────────────────────────────

export type WsClientMessage =
  | { type: "ls";          pattern: string }
  | { type: "get";         path: string }
  | { type: "set";         path: string; value: string }
  | { type: "setget";      path: string; value: string }
  | { type: "subscribe";   paths: string[]; intervalMs: number }
  | { type: "unsubscribe"; paths: string[] };

export type WsServerMessage =
  | { type: "ls";           pattern: string; count: number; paths: string[] }
  | { type: "value";        path: string; value: string; ok: boolean }
  | { type: "error";        path: string; errno: number; message: string }
  | { type: "sensor";       data: Record<string, number> }
  | { type: "connected" }
  | { type: "disconnected"; reason: string };

// ─── Navigation ─────────────────────────────────────────────────────────────

export type SelectedView = "device" | "general" | "sensors";

// ─── Channel Selection ───────────────────────────────────────────────────────
// Controls which LMS7002M channel is active for register reads/writes.
// Maps to MAC register (0x0020) value written via pageSetup override:
//   A    → 0x0001  (channel A only)
//   B    → 0x0002  (channel B only)
//   Both → 0x0003  (both channels simultaneously — shared config)

export type ChannelSelect = "A" | "B" | "Both";

// ─── App Store ──────────────────────────────────────────────────────────────

export interface AppStore {
  // Connection
  wsConnected: boolean;
  wsUrl: string;

  // Navigation
  selectedView: SelectedView;
  selectedDeviceId: string | null;
  selectedPageIndex: number;

  // Device data
  devices: DeviceInfo[];
  schemas: Record<string, RegisterSchema>;

  // Register values (live state)
  // registerValues["lms7002m_0"][0x0082] = 0x00AB
  registerValues: Record<string, Record<number, number>>;

  // General properties
  properties: DeviceProperty[];

  // Sensors
  sensorPaths: string[];
  sensorData: Record<string, SensorDataPoint[]>;
  sensorPolling: boolean;

  // UI flags
  ignoreUpdates: boolean;

  // Channel selection (LMS7002M MAC register override)
  // Only applies to devices whose pages have pageSetup entries.
  channelSelect: ChannelSelect;
  setChannelSelect: (ch: ChannelSelect) => void;
}

// ─── Demo / Mock Data ───────────────────────────────────────────────────────

export const DEMO_DEVICES: DeviceInfo[] = [
  {
    id: "lms7002m_0",
    name: "LMS7002M",
    desc: "RFIC",
    busType: "spi",
    busPath: "/debug/hw/lms7002m/0/reg",
    addrWidth: 16,
    dataWidth: 16,
    wrMask: 0x80000000,
    rdMask: 0x80000000,
  },
  {
    id: "lmk04832_0",
    name: "LMK04832",
    desc: "Clock Generator",
    busType: "spi",
    busPath: "/debug/hw/lmk04832/0/reg",
    addrWidth: 16,
    dataWidth: 8,
    wrMask: 0x80000000,
    rdMask: 0x80000000,
  },
  {
    id: "adf4002b_0",
    name: "ADF4002B",
    desc: "Phase Detector/PLL",
    busType: "spi",
    busPath: "/debug/hw/adf4002b/0/reg",
    addrWidth: 8,
    dataWidth: 24,
    wrMask: 0x80000000,
    rdMask: 0x80000000,
  },
  {
    id: "lms8001_0",
    name: "LMS8001",
    desc: "External Mixer",
    busType: "spi",
    busPath: "/debug/hw/lms8001/0/reg",
    addrWidth: 16,
    dataWidth: 16,
    wrMask: 0x80000000,
    rdMask: 0x80000000,
  },
  {
    id: "si5332_0",
    name: "SI5332",
    desc: "Clock Multiplier",
    busType: "i2c",
    busPath: "/debug/hw/si5332/0/reg",
    addrWidth: 8,
    dataWidth: 8,
    wrMask: 0,
    rdMask: 0,
  },
  {
    id: "dac80501_0",
    name: "DAC80501",
    desc: "DAC",
    busType: "spi",
    busPath: "/debug/hw/dac80501/0/reg",
    addrWidth: 8,
    dataWidth: 16,
    wrMask: 0x80000000,
    rdMask: 0x80000000,
  },
];

export const DEMO_SCHEMA_ADF4002B: RegisterSchema = {
  device: DEMO_DEVICES[2],
  enums: {
    muxcontrol: {
      0: "Tri State",
      1: "Dig LD",
      2: "N Div Out",
      3: "DVdd",
      4: "R Div Out",
      5: "OpenD LD",
      6: "SDO",
      7: "DGND",
    },
  },
  pages: [
    {
      name: "Top",
      registers: [
        {
          addr: 0x00,
          addrLow: 0x00,
          name: "REG0",
          desc: "R Counter Latch",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "LOCK_DET_PREC",
              bitsHigh: 20,
              bitsLow: 20,
              bitsList: [20],
              mask: 0x100000,
              maxValue: 1,
              options: [
                { value: 0, label: "3 cycles" },
                { value: 1, label: "5 cycles" },
              ],
              isNonContiguous: false,
            },
            {
              name: "ANTIB_PW",
              bitsHigh: 17,
              bitsLow: 16,
              bitsList: [17, 16],
              mask: 0x30000,
              maxValue: 3,
              options: [
                { value: 0, label: "2.9ns" },
                { value: 1, label: "NA" },
                { value: 2, label: "6.0ns" },
                { value: 3, label: "2.9ns" },
              ],
              isNonContiguous: false,
            },
            {
              name: "R",
              desc: "R Counter",
              bitsHigh: 15,
              bitsLow: 2,
              bitsList: Array.from({ length: 14 }, (_, i) => 15 - i),
              mask: 0xfffc,
              maxValue: 16383,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
        {
          addr: 0x01,
          addrLow: 0x01,
          name: "REG1",
          desc: "N Counter Latch",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "CP_GAIN_1",
              bitsHigh: 21,
              bitsLow: 21,
              bitsList: [21],
              mask: 0x200000,
              maxValue: 1,
              options: [
                { value: 0, label: "CP1" },
                { value: 1, label: "CP2" },
              ],
              isNonContiguous: false,
            },
            {
              name: "N",
              desc: "N Counter",
              bitsHigh: 20,
              bitsLow: 8,
              bitsList: Array.from({ length: 13 }, (_, i) => 20 - i),
              mask: 0x1fff00,
              maxValue: 8191,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
        {
          addr: 0x02,
          addrLow: 0x02,
          name: "REG2",
          desc: "Function Latch",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "PDN",
              desc: "Power Down",
              bitsHigh: 21,
              bitsLow: 3,
              bitsList: [21, 3],
              mask: 0x200008,
              maxValue: 3,
              options: [
                { value: 0, label: "Normal" },
                { value: 1, label: "Async PD" },
                { value: 2, label: "Normal" },
                { value: 3, label: "Sync PD" },
              ],
              isNonContiguous: true,
            },
            {
              name: "MUXOUT",
              desc: "Mux Output Control",
              bitsHigh: 6,
              bitsLow: 4,
              bitsList: [6, 5, 4],
              mask: 0x70,
              maxValue: 7,
              options: [
                { value: 0, label: "Tri State" },
                { value: 1, label: "Dig LD" },
                { value: 2, label: "N Div Out" },
                { value: 3, label: "DVdd" },
                { value: 4, label: "R Div Out" },
                { value: 5, label: "OpenD LD" },
                { value: 6, label: "SDO" },
                { value: 7, label: "DGND" },
              ],
              isNonContiguous: false,
            },
          ],
        },
      ],
    },
  ],
};

export const DEMO_SCHEMA_LMS7002M: RegisterSchema = {
  device: DEMO_DEVICES[0],
  enums: {},
  pages: [
    {
      name: "AFE",
      registers: [
        {
          addr: 0x0082,
          addrLow: 0x0082,
          name: "0x0082",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "ISEL_DAC_AFE",
              bitsHigh: 15,
              bitsLow: 13,
              bitsList: [15, 14, 13],
              mask: 0xe000,
              maxValue: 7,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "MODE_INTERLEAVE_AFE",
              bitsHigh: 12,
              bitsLow: 12,
              bitsList: [12],
              mask: 0x1000,
              maxValue: 1,
              options: [
                { value: 0, label: "2ADCS" },
                { value: 1, label: "INTERLEAVED" },
              ],
              isNonContiguous: false,
            },
            {
              name: "MUX_AFE_1",
              bitsHigh: 11,
              bitsLow: 10,
              bitsList: [11, 10],
              mask: 0xc00,
              maxValue: 3,
              options: [
                { value: 0, label: "MUXOFF" },
                { value: 1, label: "PDET_1" },
                { value: 2, label: "BIAS_TOP" },
                { value: 3, label: "RSSI1" },
              ],
              isNonContiguous: false,
            },
            {
              name: "PD_AFE",
              bitsHigh: 5,
              bitsLow: 5,
              bitsList: [5],
              mask: 0x20,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_G_AFE",
              bitsHigh: 0,
              bitsLow: 0,
              bitsList: [0],
              mask: 0x1,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
        {
          addr: 0x0083,
          addrLow: 0x0083,
          name: "0x0083",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "MUX_AFE_2",
              bitsHigh: 13,
              bitsLow: 12,
              bitsList: [13, 12],
              mask: 0x3000,
              maxValue: 3,
              options: [
                { value: 0, label: "MUXOFF" },
                { value: 1, label: "PDET_2" },
                { value: 2, label: "BIAS_TOP" },
                { value: 3, label: "RSSI2" },
              ],
              isNonContiguous: false,
            },
            {
              name: "PD_RX_AFE1",
              bitsHigh: 3,
              bitsLow: 3,
              bitsList: [3],
              mask: 0x8,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "PD_RX_AFE2",
              bitsHigh: 2,
              bitsLow: 2,
              bitsList: [2],
              mask: 0x4,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "PD_TX_AFE1",
              bitsHigh: 1,
              bitsLow: 1,
              bitsList: [1],
              mask: 0x2,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "PD_TX_AFE2",
              bitsHigh: 0,
              bitsLow: 0,
              bitsList: [0],
              mask: 0x1,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
      ],
    },
    {
      name: "CGEN",
      registers: [
        {
          addr: 0x0086,
          addrLow: 0x0086,
          name: "ENABLE",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "SPDUP_VCO",
              bitsHigh: 15,
              bitsLow: 15,
              bitsList: [15],
              mask: 0x8000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_G",
              bitsHigh: 0,
              bitsLow: 0,
              bitsList: [0],
              mask: 0x1,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
        {
          addr: 0x0087,
          addrLow: 0x0087,
          name: "0x0087",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "FRAC_SDM_LSB",
              bitsHigh: 15,
              bitsLow: 0,
              bitsList: Array.from({ length: 16 }, (_, i) => 15 - i),
              mask: 0xffff,
              maxValue: 65535,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
        {
          addr: 0x0088,
          addrLow: 0x0088,
          name: "0x0088",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "INT_SDM",
              bitsHigh: 13,
              bitsLow: 4,
              bitsList: Array.from({ length: 10 }, (_, i) => 13 - i),
              mask: 0x3ff0,
              maxValue: 1023,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "FRAC_SDM_MSB",
              bitsHigh: 3,
              bitsLow: 0,
              bitsList: [3, 2, 1, 0],
              mask: 0xf,
              maxValue: 15,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
      ],
    },
    {
      name: "LDO",
      registers: [
        {
          addr: 0x0092,
          addrLow: 0x0092,
          name: "0x0092",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "EN_LDO_DIG",
              bitsHigh: 15,
              bitsLow: 15,
              bitsList: [15],
              mask: 0x8000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_LDO_DIGGN",
              bitsHigh: 14,
              bitsLow: 14,
              bitsList: [14],
              mask: 0x4000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_LDO_DIGSXR",
              bitsHigh: 13,
              bitsLow: 13,
              bitsList: [13],
              mask: 0x2000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_LDO_DIGSXT",
              bitsHigh: 12,
              bitsLow: 12,
              bitsList: [12],
              mask: 0x1000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_LDO_DIVGN",
              bitsHigh: 11,
              bitsLow: 11,
              bitsList: [11],
              mask: 0x800,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "EN_LDO_DIVSXR",
              bitsHigh: 10,
              bitsLow: 10,
              bitsList: [10],
              mask: 0x400,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
      ],
    },
    {
      name: "Top",
      registers: [
        {
          addr: 0x0020,
          addrLow: 0x0020,
          name: "0x0020",
          unitCount: 1,
          bigEndian: false,
          fields: [
            {
              name: "LRST_TX_A",
              bitsHigh: 15,
              bitsLow: 15,
              bitsList: [15],
              mask: 0x8000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "MRST_TX_A",
              bitsHigh: 14,
              bitsLow: 14,
              bitsList: [14],
              mask: 0x4000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "LRST_TX_B",
              bitsHigh: 13,
              bitsLow: 13,
              bitsList: [13],
              mask: 0x2000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "MRST_TX_B",
              bitsHigh: 12,
              bitsLow: 12,
              bitsList: [12],
              mask: 0x1000,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "LRST_RX_A",
              bitsHigh: 11,
              bitsLow: 11,
              bitsList: [11],
              mask: 0x800,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
            {
              name: "MRST_RX_A",
              bitsHigh: 10,
              bitsLow: 10,
              bitsList: [10],
              mask: 0x400,
              maxValue: 1,
              options: null,
              isNonContiguous: false,
            },
          ],
        },
      ],
    },
  ],
};

export const DEMO_PROPERTIES: DeviceProperty[] = [
  { path: "/dm/sdr/0/rx/freqency",      status: "idle", unit: "Hz",   description: "RX center frequency" },
  { path: "/dm/sdr/0/tx/freqency",      status: "idle", unit: "Hz",   description: "TX center frequency" },
  { path: "/dm/sdr/0/rx/bandwidth",     status: "idle", unit: "Hz",   description: "RX filter bandwidth" },
  { path: "/dm/sdr/0/tx/bandwidth",     status: "idle", unit: "Hz",   description: "TX filter bandwidth" },
  { path: "/dm/sdr/0/rx/gain",          status: "idle", unit: "dB",   description: "Overall RX gain" },
  { path: "/dm/sdr/0/rx/gain/lna",      status: "idle", unit: "dB",   description: "RX LNA gain (0-30)" },
  { path: "/dm/sdr/0/rx/gain/vga",      status: "idle", unit: "dB",   description: "RX VGA gain (0-12)" },
  { path: "/dm/sdr/0/rx/gain/pga",      status: "idle", unit: "dB",   description: "RX PGA gain (-12 to 19)" },
  { path: "/dm/sdr/0/tx/gain",          status: "idle", unit: "dB",   description: "TX gain" },
  { path: "/dm/sdr/0/rx/path",          status: "idle", unit: "enum", description: "RX antenna path" },
  { path: "/dm/sdr/0/tx/path",          status: "idle", unit: "enum", description: "TX antenna path" },
  { path: "/dm/sdr/0/rx/dccorr",        status: "idle", unit: "-",    description: "RX DC offset correction" },
  { path: "/dm/sdr/0/tx/dccorr",        status: "idle", unit: "-",    description: "TX DC offset correction" },
  { path: "/dm/sdr/0/calibrate",        status: "idle", unit: "-",    description: "Trigger calibration (BLOCKING)" },
  { path: "/dm/sdr/refclk/frequency",   status: "idle", unit: "Hz",   description: "Reference clock frequency" },
  { path: "/dm/sdr/refclk/path",        status: "idle", unit: "enum", description: "Clock source (internal/external)" },
  { path: "/dm/sdr/0/tdd/freqency",     status: "idle", unit: "Hz",   description: "TDD mode frequency" },
  { path: "/dm/revision",               status: "idle", unit: "-",    description: "Hardware revision" },
  { path: "/dm/power/en",               status: "idle", unit: "-",    description: "Power enable" },
  { path: "/dm/debug/all",              status: "idle", unit: "-",    description: "Full debug dump" },
  { path: "/ll/sdr/max_hw_rx_chans",    status: "idle", unit: "-",    description: "Max RX channels" },
  { path: "/ll/sdr/max_hw_tx_chans",    status: "idle", unit: "-",    description: "Max TX channels" },
];

export const SENSOR_COLORS = [
  "#ef4444", "#eab308", "#22c55e", "#d946ef",
  "#06b6d4", "#f97316", "#a78bfa",
];

export const DEMO_SENSOR_PATHS = [
  "/dm/sensor/temp",
  "/dm/sensor/freqpps",
];
