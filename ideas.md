# uSDR Web Control Panel — Design Brainstorm

## Context
A professional hardware control interface for Wavelet Lab xMASS SDR devices.
Users are RF engineers and developers who need precision, clarity, and efficiency.
Light blue color scheme to reflect SDR / Wavelet Lab branding.

---

<response>
<probability>0.07</probability>
<text>

## Idea A: "Signal Lab" — Industrial Precision Dark-Light Hybrid

**Design Movement**: Swiss International Typographic Style meets Aerospace HMI

**Core Principles**:
1. Monospace-first typography — all data values in JetBrains Mono, labels in IBM Plex Sans
2. Strict horizontal rule grid — every row aligns to an 8px baseline
3. Information density over decoration — no gradients, no shadows, just crisp borders
4. Status-driven color — only meaningful data gets color (green=ok, red=error, amber=pending)

**Color Philosophy**:
- Background: near-white `#F7FAFC` with subtle cool tint
- Primary surface: white `#FFFFFF`
- Sidebar: deep slate `#0F172A` with cyan accent `#06B6D4`
- Active state: `#0EA5E9` (sky-500) border-left highlight
- Data values: `#0F172A` on `#EFF6FF` (blue-50 tinted LCD)
- Error: `#EF4444`, OK: `#10B981`, Pending: `#F59E0B`

**Layout Paradigm**:
- Fixed 240px sidebar, fluid main panel
- Register table: address | name | raw hex | fields in columns
- No cards — just rows with 1px borders
- Toolbar anchored to top of main panel

**Signature Elements**:
1. "LCD" hex displays: monospace on very-dark-blue bg, green text — like real hardware
2. Sidebar device list with colored bus-type badges (SPI=cyan, I2C=amber, VIRTUAL=gray)
3. Page tabs with underline-only active indicator

**Interaction Philosophy**:
- Instant feedback on every field change
- Hover row highlights in `#EFF6FF`
- Focus rings in `#0EA5E9`

**Animation**:
- Status badge fade-in (150ms)
- Tab slide indicator (200ms ease)
- No page transitions — engineers want speed

**Typography System**:
- Display/Headers: IBM Plex Sans SemiBold 600
- Body/Labels: IBM Plex Sans Regular 400
- Data/Values: JetBrains Mono Regular
- Sizes: 11px labels, 13px body, 14px values, 18px section headers

</text>
</response>

<response>
<probability>0.06</probability>
<text>

## Idea B: "Wavelet" — Fluid Signal-Inspired Light Interface

**Design Movement**: Material Design 3 meets Scientific Instrument UI

**Core Principles**:
1. Wave-inspired visual metaphors — subtle sine-wave dividers, frequency-grid backgrounds
2. Layered elevation — cards with 3 levels of depth using box-shadow
3. Cyan-to-blue gradient accents for interactive elements
4. Generous whitespace with compact data tables

**Color Philosophy**:
- Background: `#F0F9FF` (sky-50) — lightest possible blue tint
- Surface: white with `0 1px 3px rgba(14,165,233,0.08)` shadow
- Sidebar: `#0C4A6E` (sky-900) with `#38BDF8` (sky-400) accents
- Primary action: `#0284C7` (sky-600)
- LCD displays: `#0C0A09` bg, `#4ADE80` text
- Borders: `#BAE6FD` (sky-200)

**Layout Paradigm**:
- Sidebar with gradient header showing Wavelet Lab logo area
- Main panel with subtle grid background (1px lines at 24px intervals)
- Register rows in card-style with hover elevation
- Sensor charts full-width with legend below

**Signature Elements**:
1. Animated connection indicator — pulsing sine wave when connected
2. Register address badges with `sky-100` pill background
3. Frequency/Hz values with unit suffix in muted color

**Interaction Philosophy**:
- Smooth 200ms transitions on all interactive elements
- Dropdown menus with backdrop blur
- Field controls with focus glow in sky-blue

**Animation**:
- Page entrance: fade + translateY(8px) → 0 (200ms)
- Chart data: smooth line drawing on load
- Status changes: crossfade 150ms

**Typography System**:
- Headers: Space Grotesk Bold
- Body: Inter Regular
- Data: JetBrains Mono
- Sizes follow 12/14/16/20/28 scale

</text>
</response>

<response>
<probability>0.05</probability>
<text>

## Idea C: "Oscilloscope" — Dark Technical Dashboard

**Design Movement**: Terminal/Oscilloscope aesthetic meets Modern Dashboard

**Core Principles**:
1. Dark-first — deep navy background, everything reads like a hardware display
2. Phosphor green for active data, cyan for navigation
3. Scanline texture on chart backgrounds
4. Compact, information-dense layout

**Color Philosophy**:
- Background: `#060B14` (near-black blue)
- Surface: `#0D1B2A`
- Sidebar: `#091524` with `#00D4FF` accents
- Primary: `#00B4D8`
- LCD: `#001F0A` bg, `#39FF14` text (phosphor green)
- Grid lines: `rgba(0,212,255,0.1)`

**Layout Paradigm**:
- Full-bleed dark sidebar
- Main panel with subtle scanline overlay on charts
- Monospace everything
- Status bar at bottom

**Signature Elements**:
1. CRT-style glow on hex values
2. Animated waveform in sidebar header
3. Blinking cursor on active input

**Interaction Philosophy**:
- Terminal-style feedback
- Click sounds (optional)
- Minimal animation — hardware engineers prefer snappy

**Animation**:
- Cursor blink on inputs
- Value change: brief green flash
- Connection: terminal-style "CONNECTING..." text

**Typography System**:
- Everything: JetBrains Mono
- Headers: JetBrains Mono Bold
- Sizes: 11/13/15px

</text>
</response>

---

## Selected Design: **Idea A — "Signal Lab"**

**Rationale**: Best matches the "light blue shad modern style" requirement. Clean, professional, and readable for engineers. The IBM Plex Sans + JetBrains Mono pairing gives it a technical precision feel without being dark/terminal-style. The light blue tinted background with deep slate sidebar creates a clear visual hierarchy that works well for dense register tables and sensor dashboards.

**Key decisions committed**:
- Light background (`#F7FAFC`) with deep slate sidebar (`#0F172A`)
- Cyan/sky blue accents throughout (`#0EA5E9`, `#06B6D4`)
- JetBrains Mono for all data values
- IBM Plex Sans for UI text
- LCD-style hex displays (dark bg, green text)
- SPI/I2C/VIRTUAL bus type badges
- Underline-only tab active indicator
